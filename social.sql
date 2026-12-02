-- pokedex.world — social, trading and moderation schema.
-- Run AFTER supabase.sql (it extends the chat trigger and uses chat_messages).
-- Safe to re-run. Paste into Supabase -> SQL Editor -> Run.

-- =====================================================================
-- 1. PROFILES
-- =====================================================================
create table if not exists public.profiles (
  user_id        uuid primary key references auth.users(id) on delete cascade,
  username       text not null check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  display_name   text check (char_length(display_name) <= 40),
  bio            text check (char_length(bio) <= 300),
  avatar_url     text check (char_length(avatar_url) <= 500),
  banner_url     text check (char_length(banner_url) <= 500),
  team           text check (team in ('valor','mystic','instinct')),
  friend_code    text check (friend_code ~ '^[0-9]{12}$'),
  slug           text check (slug ~ '^[a-z0-9_-]{3,30}$'),
  theme          text not null default 'indigo' check (theme in ('indigo','rose','forest','sunset','midnight')),
  hide_shinies      boolean not null default false,
  hide_completion   boolean not null default false,
  hide_badges       boolean not null default false,
  hide_leaderboard  boolean not null default false,
  caught_count   int not null default 0 check (caught_count between 0 and 20000),
  shiny_count    int not null default 0 check (shiny_count  between 0 and 20000),
  lucky_count    int not null default 0 check (lucky_count  between 0 and 20000),
  hundo_count    int not null default 0 check (hundo_count  between 0 and 20000),
  completion_pct int not null default 0 check (completion_pct between 0 and 100),
  stats_updated_at timestamptz,
  views          int not null default 0,
  is_admin       boolean not null default false,
  is_mod         boolean not null default false,
  banned_until   timestamptz,
  created_at     timestamptz not null default now()
);
create unique index if not exists profiles_username_lc on public.profiles (lower(username));
create unique index if not exists profiles_slug_lc on public.profiles (lower(slug)) where slug is not null;

alter table public.profiles enable row level security;
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to anon, authenticated using (true);
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Role, ban and view columns are NOT in the update grant: users can't promote or unban themselves.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant update (display_name, bio, avatar_url, banner_url, team, friend_code, slug, theme,
              hide_shinies, hide_completion, hide_badges, hide_leaderboard,
              caught_count, shiny_count, lucky_count, hundo_count, completion_pct, stats_updated_at)
  on public.profiles to authenticated;

-- helper checks (security definer so they work inside RLS policies)
create or replace function public.is_admin() returns boolean
  language sql stable security definer set search_path = public as
  $$ select coalesce((select is_admin from public.profiles where user_id = auth.uid()), false) $$;
create or replace function public.is_staff() returns boolean
  language sql stable security definer set search_path = public as
  $$ select coalesce((select is_admin or is_mod from public.profiles where user_id = auth.uid()), false) $$;
grant execute on function public.is_admin(), public.is_staff() to anon, authenticated;

-- new accounts get a profile automatically
create or replace function public.handle_new_user() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (user_id, username)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'username',''), 'user' || substr(new.id::text, 1, 8)))
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- safety net used by the site if a profile row is ever missing
create or replace function public.ensure_my_profile() returns void
  language plpgsql security definer set search_path = public, auth as $$
declare uname text;
begin
  if auth.uid() is null then return; end if;
  select coalesce(nullif(raw_user_meta_data->>'username',''), 'user' || substr(id::text, 1, 8)) into uname
    from auth.users where id = auth.uid();
  begin
    insert into public.profiles (user_id, username) values (auth.uid(), uname) on conflict do nothing;
  exception when unique_violation then
    insert into public.profiles (user_id, username) values (auth.uid(), 'user' || substr(auth.uid()::text, 1, 8)) on conflict do nothing;
  end;
end $$;
grant execute on function public.ensure_my_profile() to authenticated;

-- existing accounts (created before this script)
insert into public.profiles (user_id, username)
select id, coalesce(nullif(raw_user_meta_data->>'username',''), 'user' || substr(id::text, 1, 8)) from auth.users
on conflict do nothing;

-- profile view counter (never counts your own views)
create or replace function public.bump_profile_views(p_user uuid) returns void
  language sql security definer set search_path = public as
  $$ update public.profiles set views = views + 1 where user_id = p_user and p_user is distinct from auth.uid() $$;
grant execute on function public.bump_profile_views(uuid) to anon, authenticated;

-- =====================================================================
-- 2. FOLLOWS
-- =====================================================================
create table if not exists public.follows (
  follower_id uuid not null references public.profiles(user_id) on delete cascade,
  followee_id uuid not null references public.profiles(user_id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index if not exists follows_followee on public.follows (followee_id);
alter table public.follows enable row level security;
drop policy if exists follows_read on public.follows;
create policy follows_read on public.follows for select to anon, authenticated using (true);
drop policy if exists follows_insert on public.follows;
create policy follows_insert on public.follows for insert to authenticated with check (follower_id = auth.uid());
drop policy if exists follows_delete on public.follows;
create policy follows_delete on public.follows for delete to authenticated using (follower_id = auth.uid());
grant select on public.follows to anon, authenticated;
grant insert, delete on public.follows to authenticated;

-- =====================================================================
-- 3. BADGES (admin-granted)
-- =====================================================================
create table if not exists public.badges (
  id          text primary key check (id ~ '^[a-z0-9_-]{2,30}$'),
  name        text not null check (char_length(name) between 1 and 40),
  description text not null default '' check (char_length(description) <= 200),
  emoji       text not null default '🏅' check (char_length(emoji) <= 8),
  created_at  timestamptz not null default now()
);
create table if not exists public.user_badges (
  user_id    uuid not null references public.profiles(user_id) on delete cascade,
  badge_id   text not null references public.badges(id) on delete cascade,
  awarded_at timestamptz not null default now(),
  primary key (user_id, badge_id)
);
alter table public.badges enable row level security;
alter table public.user_badges enable row level security;
drop policy if exists badges_read on public.badges;
create policy badges_read on public.badges for select to anon, authenticated using (true);
drop policy if exists badges_admin on public.badges;
create policy badges_admin on public.badges for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists user_badges_read on public.user_badges;
create policy user_badges_read on public.user_badges for select to anon, authenticated using (true);
drop policy if exists user_badges_admin on public.user_badges;
create policy user_badges_admin on public.user_badges for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.badges, public.user_badges to anon, authenticated;
grant insert, update, delete on public.badges, public.user_badges to authenticated;
insert into public.badges (id, name, description, emoji) values
  ('founder', 'Founder', 'Here from the start', '👑'),
  ('shiny-hunter', 'Shiny Hunter', 'Serious shiny collector', '✨'),
  ('helper', 'Helper', 'Helps the community', '💜')
on conflict do nothing;

-- =====================================================================
-- 4. TRADE LISTS  (item key = catalog id, or "<id>:s" for the shiny version)
-- =====================================================================
create table if not exists public.trade_lists (
  user_id    uuid primary key references public.profiles(user_id) on delete cascade,
  offering   text[] not null default '{}' check (cardinality(offering) <= 200),
  wanting    text[] not null default '{}' check (cardinality(wanting)  <= 200),
  note       text check (char_length(note) <= 200),
  updated_at timestamptz not null default now()
);
create index if not exists trade_lists_offering on public.trade_lists using gin (offering);
create index if not exists trade_lists_wanting  on public.trade_lists using gin (wanting);
alter table public.trade_lists enable row level security;
drop policy if exists trade_read on public.trade_lists;
create policy trade_read on public.trade_lists for select to anon, authenticated using (true);
drop policy if exists trade_insert on public.trade_lists;
create policy trade_insert on public.trade_lists for insert to authenticated with check (user_id = auth.uid());
drop policy if exists trade_update on public.trade_lists;
create policy trade_update on public.trade_lists for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists trade_delete on public.trade_lists;
create policy trade_delete on public.trade_lists for delete to authenticated using (user_id = auth.uid());
grant select on public.trade_lists to anon, authenticated;
grant insert, update, delete on public.trade_lists to authenticated;

-- =====================================================================
-- 5. MODERATION: reports, bans, appeals, log
-- =====================================================================
create table if not exists public.content_reports (
  id          bigint generated always as identity primary key,
  reporter_id uuid not null default auth.uid() references public.profiles(user_id) on delete cascade,
  target_user uuid references public.profiles(user_id) on delete cascade,
  message_id  bigint,
  message_text text check (char_length(message_text) <= 300),
  reason      text not null check (char_length(reason) between 3 and 300),
  status      text not null default 'open' check (status in ('open','resolved','dismissed')),
  created_at  timestamptz not null default now(),
  resolved_by uuid
);
alter table public.content_reports enable row level security;
drop policy if exists reports_insert on public.content_reports;
create policy reports_insert on public.content_reports for insert to authenticated with check (reporter_id = auth.uid());
drop policy if exists reports_staff on public.content_reports;
create policy reports_staff on public.content_reports for select to authenticated using (public.is_staff());
drop policy if exists reports_staff_upd on public.content_reports;
create policy reports_staff_upd on public.content_reports for update to authenticated using (public.is_staff()) with check (public.is_staff());
grant select, insert, update on public.content_reports to authenticated;

create table if not exists public.ban_appeals (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references public.profiles(user_id) on delete cascade,
  text       text not null check (char_length(text) between 5 and 500),
  status     text not null default 'open' check (status in ('open','accepted','rejected')),
  created_at timestamptz not null default now(),
  resolved_by uuid
);
create unique index if not exists one_open_appeal on public.ban_appeals (user_id) where status = 'open';
alter table public.ban_appeals enable row level security;
drop policy if exists appeals_insert on public.ban_appeals;
create policy appeals_insert on public.ban_appeals for insert to authenticated with check (user_id = auth.uid());
drop policy if exists appeals_read on public.ban_appeals;
create policy appeals_read on public.ban_appeals for select to authenticated using (user_id = auth.uid() or public.is_staff());
grant select, insert on public.ban_appeals to authenticated;

create table if not exists public.mod_actions (
  id         bigint generated always as identity primary key,
  actor      uuid,
  actor_name text,
  target     uuid,
  target_name text,
  action     text not null,
  detail     text,
  created_at timestamptz not null default now()
);
alter table public.mod_actions enable row level security;
drop policy if exists modlog_staff on public.mod_actions;
create policy modlog_staff on public.mod_actions for select to authenticated using (public.is_staff());
grant select on public.mod_actions to authenticated;

create or replace function public._log_mod(p_target uuid, p_action text, p_detail text) returns void
  language plpgsql security definer set search_path = public as $$
begin
  insert into public.mod_actions (actor, actor_name, target, target_name, action, detail)
  values (auth.uid(), (select username from public.profiles where user_id = auth.uid()),
          p_target, (select username from public.profiles where user_id = p_target), p_action, p_detail);
end $$;

-- ban for N hours (NULL = permanent)
create or replace function public.mod_ban(target uuid, hours int, reason text) returns void
  language plpgsql security definer set search_path = public as $$
declare t public.profiles;
begin
  if not public.is_staff() then raise exception 'Not allowed'; end if;
  select * into t from public.profiles where user_id = target;
  if t.user_id is null then raise exception 'User not found'; end if;
  if target = auth.uid() then raise exception 'You cannot ban yourself'; end if;
  if t.is_admin or (t.is_mod and not public.is_admin()) then raise exception 'You cannot ban this user'; end if;
  update public.profiles set banned_until = case when hours is null then timestamptz '9999-12-31' else now() + make_interval(hours => hours) end
    where user_id = target;
  perform public._log_mod(target, 'ban', coalesce(hours::text || 'h', 'permanent') || ' — ' || coalesce(reason, ''));
end $$;

create or replace function public.mod_unban(target uuid) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'Not allowed'; end if;
  update public.profiles set banned_until = null where user_id = target;
  perform public._log_mod(target, 'unban', null);
end $$;

create or replace function public.admin_set_role(target uuid, role text) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if target = auth.uid() then raise exception 'You cannot change your own role'; end if;
  if role not in ('admin','mod','none') then raise exception 'Bad role'; end if;
  update public.profiles set is_admin = (role = 'admin'), is_mod = (role = 'mod') where user_id = target;
  perform public._log_mod(target, 'role', role);
end $$;

create or replace function public.resolve_appeal(appeal bigint, accept boolean) returns void
  language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  if not public.is_staff() then raise exception 'Not allowed'; end if;
  update public.ban_appeals set status = case when accept then 'accepted' else 'rejected' end, resolved_by = auth.uid()
    where id = appeal and status = 'open' returning user_id into uid;
  if accept and uid is not null then update public.profiles set banned_until = null where user_id = uid; end if;
  perform public._log_mod(uid, case when accept then 'appeal accepted' else 'appeal rejected' end, null);
end $$;

-- the banned user reads their own reason here
create or replace function public.my_ban_info() returns table (banned_until timestamptz, reason text)
  language sql stable security definer set search_path = public as $$
  select p.banned_until,
         (select m.detail from public.mod_actions m where m.target = p.user_id and m.action = 'ban' order by m.id desc limit 1)
  from public.profiles p where p.user_id = auth.uid() and p.banned_until > now() $$;

create or replace function public.admin_stats() returns json
  language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'Not allowed'; end if;
  return json_build_object(
    'users',        (select count(*) from public.profiles),
    'new_7d',       (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'active_24h',   (select count(*) from public.progress where updated_at > now() - interval '24 hours'),
    'messages_24h', (select count(*) from public.chat_messages where created_at > now() - interval '24 hours'),
    'banned',       (select count(*) from public.profiles where banned_until > now()),
    'open_reports', (select count(*) from public.content_reports where status = 'open'),
    'open_appeals', (select count(*) from public.ban_appeals where status = 'open'));
end $$;

revoke execute on function public.mod_ban(uuid,int,text), public.mod_unban(uuid), public.admin_set_role(uuid,text),
  public.resolve_appeal(bigint,boolean), public.my_ban_info(), public.admin_stats(), public._log_mod(uuid,text,text) from public, anon;
grant execute on function public.mod_ban(uuid,int,text), public.mod_unban(uuid), public.admin_set_role(uuid,text),
  public.resolve_appeal(bigint,boolean), public.my_ban_info(), public.admin_stats() to authenticated;

-- =====================================================================
-- 6. CHAT: staff can delete messages, banned users can't post
-- =====================================================================
create or replace function public.chat_before_insert() returns trigger
  language plpgsql security definer set search_path = public, auth as $$
declare uname text; last_at timestamptz;
begin
  if exists (select 1 from public.profiles where user_id = new.user_id and banned_until > now()) then
    raise exception 'You are banned';
  end if;
  select username into uname from public.profiles where user_id = new.user_id;
  if uname is null then
    select raw_user_meta_data->>'username' into uname from auth.users where id = new.user_id;
  end if;
  new.username := coalesce(nullif(uname, ''), 'Trainer');
  new.text := btrim(new.text);
  select max(created_at) into last_at from public.chat_messages where user_id = new.user_id;
  if last_at is not null and now() - last_at < interval '1 second' then
    raise exception 'You are sending messages too fast';
  end if;
  return new;
end $$;

drop policy if exists chat_delete_staff on public.chat_messages;
create policy chat_delete_staff on public.chat_messages for delete to authenticated using (public.is_staff());
grant delete on public.chat_messages to authenticated;

-- =====================================================================
-- 7. ANNOUNCEMENTS, EVENTS, SUGGESTIONS
-- =====================================================================
create table if not exists public.announcements (
  id         bigint generated always as identity primary key,
  text       text not null check (char_length(text) between 1 and 300),
  starts_at  timestamptz not null default now(),
  ends_at    timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.events (
  id          bigint generated always as identity primary key,
  title       text not null check (char_length(title) between 1 and 80),
  description text check (char_length(description) <= 300),
  url         text check (char_length(url) <= 300),
  starts_at   timestamptz not null,
  ends_at     timestamptz,
  created_at  timestamptz not null default now()
);
alter table public.announcements enable row level security;
alter table public.events enable row level security;
drop policy if exists ann_read on public.announcements;
create policy ann_read on public.announcements for select to anon, authenticated using (true);
drop policy if exists ann_admin on public.announcements;
create policy ann_admin on public.announcements for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists ev_read on public.events;
create policy ev_read on public.events for select to anon, authenticated using (true);
drop policy if exists ev_admin on public.events;
create policy ev_admin on public.events for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.announcements, public.events to anon, authenticated;
grant insert, update, delete on public.announcements, public.events to authenticated;

create table if not exists public.suggestions (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references public.profiles(user_id) on delete cascade,
  text       text not null check (char_length(text) between 5 and 500),
  status     text not null default 'open' check (status in ('open','planned','done','declined')),
  created_at timestamptz not null default now()
);
create table if not exists public.suggestion_votes (
  suggestion_id bigint not null references public.suggestions(id) on delete cascade,
  user_id       uuid not null default auth.uid() references public.profiles(user_id) on delete cascade,
  primary key (suggestion_id, user_id)
);
alter table public.suggestions enable row level security;
alter table public.suggestion_votes enable row level security;
drop policy if exists sug_read on public.suggestions;
create policy sug_read on public.suggestions for select to anon, authenticated using (true);
drop policy if exists sug_insert on public.suggestions;
create policy sug_insert on public.suggestions for insert to authenticated
  with check (user_id = auth.uid() and status = 'open' and not exists (select 1 from public.profiles where user_id = auth.uid() and banned_until > now()));
drop policy if exists sug_staff_upd on public.suggestions;
create policy sug_staff_upd on public.suggestions for update to authenticated using (public.is_staff()) with check (public.is_staff());
drop policy if exists sug_delete on public.suggestions;
create policy sug_delete on public.suggestions for delete to authenticated using (user_id = auth.uid() or public.is_staff());
drop policy if exists sv_read on public.suggestion_votes;
create policy sv_read on public.suggestion_votes for select to anon, authenticated using (true);
drop policy if exists sv_insert on public.suggestion_votes;
create policy sv_insert on public.suggestion_votes for insert to authenticated with check (user_id = auth.uid());
drop policy if exists sv_delete on public.suggestion_votes;
create policy sv_delete on public.suggestion_votes for delete to authenticated using (user_id = auth.uid());
grant select on public.suggestions, public.suggestion_votes to anon, authenticated;
grant insert, delete on public.suggestions to authenticated;
grant update (status) on public.suggestions to authenticated;
grant insert, delete on public.suggestion_votes to authenticated;

-- =====================================================================
-- 8. MAKE YOURSELF THE FIRST ADMIN (run once, with YOUR username)
-- =====================================================================
-- update public.profiles set is_admin = true where lower(username) = lower('YOUR_USERNAME');
