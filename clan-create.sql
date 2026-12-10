-- User clan creation (app unlocks at site level 20)
-- Run once in Supabase SQL Editor.

alter table public.clans add column if not exists owner_id uuid references auth.users(id);
alter table public.clans add column if not exists name text;
alter table public.clans add column if not exists description text;
alter table public.profiles add column if not exists clan_role text;

drop policy if exists "clans_user_insert" on public.clans;
create policy "clans_user_insert" on public.clans for insert to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "clans_owner_update" on public.clans;
create policy "clans_owner_update" on public.clans for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Allow joining a clan you own (Create clan sets profiles.clan) and leaving a clan.
create or replace function public.guard_clan() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if new.clan is distinct from old.clan then
    if exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin) then
      null;
    elsif new.clan is not null and exists (
      select 1 from public.clans c where c.tag = new.clan and c.owner_id = auth.uid()
    ) then
      null;
    elsif new.clan is null then
      null; -- leave clan
    else
      raise exception 'Only admins can change clans';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists guard_clan on public.profiles;
create trigger guard_clan before update on public.profiles
  for each row execute function public.guard_clan();

-- Also run clan-requests.sql for join requests.
