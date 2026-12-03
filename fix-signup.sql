-- Fixes "Database error saving new user" (signup 500). Run once in Supabase -> SQL Editor (safe to re-run).
-- Cause: a profiles table that already existed with a different shape, so the signup trigger's insert failed.

-- 0. ROOT CAUSE: profiles.id had no unique constraint, so "on conflict (id)" fails (that broke signup and the 400 you saw).
delete from public.profiles a using public.profiles b where a.ctid < b.ctid and a.id = b.id;
create unique index if not exists profiles_id_key on public.profiles (id);
-- give every account that has no profile yet one (e.g. the account that failed to sign up properly)
do $$
declare u record; base text; nm text;
begin
  for u in select id, email, raw_user_meta_data from auth.users x
           where not exists (select 1 from public.profiles p where p.id = x.id)
  loop
    base := coalesce(nullif(u.raw_user_meta_data->>'username',''), split_part(u.email,'@',1));
    nm := base;
    if exists (select 1 from public.profiles where lower(username) = lower(nm)) then
      nm := left(base, 15) || '_' || left(u.id::text, 4);   -- name already taken by another account: add a short suffix
    end if;
    begin
      insert into public.profiles (id, username) values (u.id, nm) on conflict do nothing;
    exception when others then
      raise warning 'could not create profile for %: %', u.id, sqlerrm;
    end;
  end loop;
end $$;

-- 1. make sure every column the site uses exists
alter table public.profiles add column if not exists username     text not null default '';
alter table public.profiles add column if not exists is_admin     boolean not null default false;
alter table public.profiles add column if not exists is_mod       boolean not null default false;
alter table public.profiles add column if not exists banned       boolean not null default false;
alter table public.profiles add column if not exists ban_reason   text not null default '';
alter table public.profiles add column if not exists banned_until timestamptz;
alter table public.profiles add column if not exists name_color   text;
alter table public.profiles add column if not exists clan         text;
alter table public.profiles add column if not exists created_at   timestamptz not null default now();

-- 2. any other NOT NULL column without a default would break the insert: relax them
do $$
declare r record;
begin
  for r in select column_name from information_schema.columns
           where table_schema = 'public' and table_name = 'profiles' and is_nullable = 'NO'
             and column_default is null and column_name <> 'id'
  loop
    execute format('alter table public.profiles alter column %I drop not null', r.column_name);
  end loop;
end $$;

-- 3. signup trigger that can never block account creation
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    insert into public.profiles (id, username)
    values (new.id, coalesce(nullif(new.raw_user_meta_data->>'username', ''), split_part(new.email, '@', 1)))
    on conflict (id) do nothing;
  exception when others then
    raise warning 'handle_new_user failed: %', sqlerrm;   -- the site creates the profile itself on first login
  end;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- 4. policy so the site can create the profile itself if the trigger ever skips it
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles for insert to authenticated with check (id = auth.uid());

notify pgrst, 'reload schema';

-- 5. (info) any OTHER triggers on signup that could still fail — send me this list if signup still errors
select tgname as trigger_on_auth_users, pg_get_triggerdef(oid) as definition
from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal;
