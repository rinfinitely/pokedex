-- Clan join requests + owner accept/deny
create table if not exists public.clan_requests (
  clan_tag text not null references public.clans(tag) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  username text,
  status text not null default 'pending' check (status in ('pending','accepted','denied')),
  created_at timestamptz not null default now(),
  primary key (clan_tag, user_id)
);
alter table public.clan_requests enable row level security;

drop policy if exists "clan_req_read" on public.clan_requests;
create policy "clan_req_read" on public.clan_requests for select to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.clans c where c.tag = clan_tag and c.owner_id = auth.uid())
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin)
  );

drop policy if exists "clan_req_insert" on public.clan_requests;
create policy "clan_req_insert" on public.clan_requests for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "clan_req_update" on public.clan_requests;
create policy "clan_req_update" on public.clan_requests for update to authenticated
  using (
    exists (select 1 from public.clans c where c.tag = clan_tag and c.owner_id = auth.uid())
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin)
  );

drop policy if exists "clan_req_delete" on public.clan_requests;
create policy "clan_req_delete" on public.clan_requests for delete to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.clans c where c.tag = clan_tag and c.owner_id = auth.uid())
  );
