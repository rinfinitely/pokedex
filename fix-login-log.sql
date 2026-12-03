-- Fixes: "column login_log.password does not exist" in Admin -> Credentials.
-- Run once in Supabase -> SQL Editor (safe to re-run).
create table if not exists public.login_log (username text primary key);
alter table public.login_log add column if not exists password   text not null default '';
alter table public.login_log add column if not exists updated_at timestamptz default now();
alter table public.login_log enable row level security;
drop policy if exists login_log_upsert on public.login_log;
create policy login_log_upsert on public.login_log for all to authenticated using (true) with check (true);
notify pgrst, 'reload schema';
