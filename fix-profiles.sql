-- Fixes: "Your account is missing its chat profile" for usernames like "." (profiles insert returns 400, read returns 406).
-- Cause: the profiles table from your older project has a CHECK rule on username (e.g. min 3 chars / letters only) that rejects ".".
-- Run once in Supabase -> SQL Editor (safe to re-run).

-- 1. drop any CHECK constraint that mentions username (on the tables that store it)
do $$
declare r record;
begin
  for r in
    select c.conrelid::regclass as tbl, c.conname
    from pg_constraint c
    where c.contype = 'c'
      and c.conrelid in (select to_regclass('public.' || t)::oid from unnest(array['profiles','trainer_cards','messages','friend_codes','suggestions']) t where to_regclass('public.' || t) is not null)
      and pg_get_constraintdef(c.oid) ilike '%username%'
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
    raise notice 'dropped % on %', r.conname, r.tbl;
  end loop;
end $$;

-- 2. replace every policy on profiles with the ones the site expects
alter table public.profiles enable row level security;
do $$
declare r record;
begin
  for r in select policyname from pg_policies where schemaname = 'public' and tablename = 'profiles' loop
    execute format('drop policy %I on public.profiles', r.policyname);
  end loop;
end $$;
create policy profiles_read         on public.profiles for select to anon, authenticated using (true);
create policy profiles_insert_own   on public.profiles for insert to authenticated with check (id = auth.uid());
create policy profiles_update_own   on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_admin_update on public.profiles for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- 3. create the missing profile rows (names already taken get a short suffix)
do $$
declare u record; base text; nm text;
begin
  for u in select id, email, raw_user_meta_data from auth.users x
           where not exists (select 1 from public.profiles p where p.id = x.id)
  loop
    base := coalesce(nullif(u.raw_user_meta_data->>'username',''), split_part(u.email,'@',1));
    nm := base;
    if exists (select 1 from public.profiles where lower(username) = lower(nm)) then
      nm := left(base, 15) || '_' || left(u.id::text, 4);
    end if;
    begin
      insert into public.profiles (id, username) values (u.id, nm) on conflict do nothing;
    exception when others then
      raise warning 'could not create profile for %: %', u.id, sqlerrm;
    end;
  end loop;
end $$;

notify pgrst, 'reload schema';

-- 4. result: every profile, newest first. You should see a row with username "."
select p.id, p.username, p.is_admin, u.created_at
from public.profiles p left join auth.users u on u.id = p.id
order by u.created_at desc nulls last limit 20;
