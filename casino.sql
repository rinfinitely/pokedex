-- casino.sql — leaderboard for the PokéCoin casino. Run once in the Supabase SQL editor.
create table if not exists public.casino_coins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  username   text   not null default '',
  coins      bigint not null default 100 check (coins >= 0 and coins <= 9999999),
  updated_at timestamptz not null default now()
);
create index if not exists casino_coins_rank on public.casino_coins (coins desc);
alter table public.casino_coins enable row level security;

drop policy if exists "casino leaderboard is public" on public.casino_coins;
create policy "casino leaderboard is public" on public.casino_coins for select using (true);
drop policy if exists "casino insert own row" on public.casino_coins;
create policy "casino insert own row" on public.casino_coins for insert with check (auth.uid() = user_id);
drop policy if exists "casino update own row" on public.casino_coins;
create policy "casino update own row" on public.casino_coins for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
-- Note: balances are reported by the browser, so a determined user could edit their own number.
-- This is a for-fun leaderboard; for tamper-proof coins, move the games into Edge Functions / RPCs.

-- If you created the table earlier (cap was 100,000,000), lower the cap to 9,999,999 with:
--   alter table public.casino_coins drop constraint if exists casino_coins_coins_check;
--   update public.casino_coins set coins = least(coins, 9999999);
--   alter table public.casino_coins add constraint casino_coins_coins_check check (coins >= 0 and coins <= 9999999);
