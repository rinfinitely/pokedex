-- pokedex.world — Supabase schema. Paste into Supabase -> SQL Editor -> Run.
-- Safe to re-run.

-- ============ Progress (one row per user) ============
create table if not exists public.progress (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.progress enable row level security;

drop policy if exists "progress_select_own" on public.progress;
drop policy if exists "progress_insert_own" on public.progress;
drop policy if exists "progress_update_own" on public.progress;
drop policy if exists "progress_delete_own" on public.progress;

create policy "progress_select_own" on public.progress
  for select using (auth.uid() = user_id);
create policy "progress_insert_own" on public.progress
  for insert with check (auth.uid() = user_id);
create policy "progress_update_own" on public.progress
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "progress_delete_own" on public.progress
  for delete using (auth.uid() = user_id);

-- ============ Global chat ============
create table if not exists public.chat_messages (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  username   text not null default 'Trainer',
  text       text not null check (char_length(text) between 1 and 300),
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_created_idx on public.chat_messages (created_at desc);

alter table public.chat_messages enable row level security;

drop policy if exists "chat_read_signed_in" on public.chat_messages;
drop policy if exists "chat_insert_own" on public.chat_messages;

create policy "chat_read_signed_in" on public.chat_messages
  for select to authenticated using (true);
create policy "chat_insert_own" on public.chat_messages
  for insert to authenticated with check (auth.uid() = user_id);
-- No update/delete policies: messages can't be edited or removed by users.
-- (Delete spam yourself from the Table Editor.)

-- Server-side: force the username from the account (clients can't spoof it)
-- and rate-limit to one message per second per user.
create or replace function public.chat_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uname text;
  last_at timestamptz;
begin
  select raw_user_meta_data->>'username' into uname from auth.users where id = new.user_id;
  new.username := coalesce(nullif(uname, ''), 'Trainer');
  new.text := btrim(new.text);

  select max(created_at) into last_at from public.chat_messages where user_id = new.user_id;
  if last_at is not null and now() - last_at < interval '1 second' then
    raise exception 'You are sending messages too fast';
  end if;
  return new;
end;
$$;

drop trigger if exists chat_before_insert on public.chat_messages;
create trigger chat_before_insert
  before insert on public.chat_messages
  for each row execute function public.chat_before_insert();

-- Live chat updates
do $$
begin
  alter publication supabase_realtime add table public.chat_messages;
exception when duplicate_object then null;
end $$;

-- ============ Permissions for the Data API ============
-- Newer Supabase projects do NOT auto-grant access to tables you create.
-- Without these you get HTTP 403 even though the RLS policies above are right.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.progress      to authenticated;
grant select, insert                 on public.chat_messages to authenticated;
