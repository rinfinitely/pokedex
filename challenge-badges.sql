-- Achievement challenge badges (Pokémon Master, Unown Collector, region masters, variant masters ...).
-- Run ONCE in Supabase -> SQL Editor. Safe to re-run. Run it after features.sql.
--
-- 1. Lets badges.metric hold the new challenge ids (ch_pokemon_master, ch_unown_collector, ...).
--    The real goal for each one is worked out live by the site (challenges.js), e.g. "every released species",
--    so the threshold stored here is only a placeholder.
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.badges'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%metric%' and pg_get_constraintdef(oid) not ilike '%kind%'
  loop
    execute format('alter table public.badges drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.badges add constraint badges_metric_check
  check (metric is null or metric in ('caught', 'pct', 'shiny', 'special', 'trade_items', 'friend_code') or metric ~ '^ch_[a-z0-9_]{2,40}$');

-- 2. The badges. Upload artwork for any of them later in Insights -> Badge manager (the emoji is used until you do).
insert into public.badges (slug, name, description, kind, metric, threshold, emoji, color, sort) values
  ('pokemon-master', 'Pokémon Master', 'Register every released Pokémon in the base Pokédex. Shinies, forms and costumes don’t count.', 'milestone', 'ch_pokemon_master', 1, '🏆', '#ffd23f', 200),
  ('shiny-pokemon-master', 'Shiny Pokémon Master', 'Register the shiny of every released Pokémon that has one.', 'milestone', 'ch_shiny_pokemon_master', 1, '✨', '#ffe27a', 210),
  ('legend-keeper', 'Legend Keeper', 'Register every released Legendary, Mythical and Ultra Beast.', 'milestone', 'ch_legend_keeper', 1, '🐉', '#b36bff', 220),
  ('region-kanto', 'Kanto Master', 'Register every released Pokémon from Kanto (#1–151).', 'milestone', 'ch_region_kanto', 1, '🌿', '#6fcf97', 230),
  ('region-johto', 'Johto Master', 'Register every released Pokémon from Johto (#152–251).', 'milestone', 'ch_region_johto', 1, '🔔', '#f4c96b', 240),
  ('region-hoenn', 'Hoenn Master', 'Register every released Pokémon from Hoenn (#252–386).', 'milestone', 'ch_region_hoenn', 1, '🌊', '#4f9dff', 250),
  ('region-sinnoh', 'Sinnoh Master', 'Register every released Pokémon from Sinnoh (#387–493).', 'milestone', 'ch_region_sinnoh', 1, '❄️', '#9db4ff', 260),
  ('region-unova', 'Unova Master', 'Register every released Pokémon from Unova (#494–649).', 'milestone', 'ch_region_unova', 1, '🗽', '#cbd5e1', 270),
  ('region-kalos', 'Kalos Master', 'Register every released Pokémon from Kalos (#650–721).', 'milestone', 'ch_region_kalos', 1, '🗼', '#d28bff', 280),
  ('region-alola', 'Alola Master', 'Register every released Pokémon from Alola (#722–809).', 'milestone', 'ch_region_alola', 1, '🌴', '#ff9f43', 290),
  ('region-galar-hisui', 'Galar & Hisui Master', 'Register every released Pokémon from Galar & Hisui (#810–905).', 'milestone', 'ch_region_galar_hisui', 1, '⚔️', '#ff6b6b', 300),
  ('region-paldea', 'Paldea Master', 'Register every released Pokémon from Paldea (#906–1025).', 'milestone', 'ch_region_paldea', 1, '🍇', '#b36bff', 310),
  ('shadow-master', 'Shadow Master', 'Tick every card on the Shadow tab.', 'milestone', 'ch_shadow_master', 1, '🌑', '#8b5cf6', 320),
  ('purified-master', 'Purification Master', 'Tick every card on the Purified tab.', 'milestone', 'ch_purified_master', 1, '💧', '#60d5ff', 330),
  ('lucky-master', 'Lucky Master', 'Tick every card on the Lucky tab.', 'milestone', 'ch_lucky_master', 1, '🍀', '#f4c96b', 340),
  ('hundo-master', 'Hundo Master', 'Tick every card on the 100% (Hundo) tab.', 'milestone', 'ch_hundo_master', 1, '💯', '#ff6b6b', 350),
  ('mega-master', 'Mega Master', 'Tick every card on the Mega tab.', 'milestone', 'ch_mega_master', 1, '🧬', '#ff9f43', 360),
  ('dynamax-master', 'Dynamax Master', 'Tick every card on the Dynamax tab.', 'milestone', 'ch_dynamax_master', 1, '🔴', '#ff4d6d', 370),
  ('gigantamax-master', 'Gigantamax Master', 'Tick every card on the Gigantamax tab.', 'milestone', 'ch_gigantamax_master', 1, '🌋', '#e11d48', 380),
  ('xxl-master', 'XXL Master', 'Tick every card on the XXL tab.', 'milestone', 'ch_xxl_master', 1, '🦣', '#4fd1c5', 390),
  ('xxs-master', 'XXS Master', 'Tick every card on the XXS tab.', 'milestone', 'ch_xxs_master', 1, '🐜', '#f687b3', 400),
  ('regional-master', 'Regional Form Master', 'Tick every card on the Regional forms tab (Alolan, Galarian, Hisuian, Paldean).', 'milestone', 'ch_regional_master', 1, '🗺️', '#34d399', 410),
  ('unown-scholar', 'Unown Scholar', 'Collect every regular Unown form (A–Z, ! and ?).', 'milestone', 'ch_unown_scholar', 1, '📖', '#a78bfa', 420),
  ('unown-collector', 'Unown Collector', 'Collect every Unown form in both regular and shiny — all 56.', 'milestone', 'ch_unown_collector', 1, '🔤', '#7c3aed', 430),
  ('vivillon-collector', 'Vivillon Collector', 'Collect every Vivillon pattern, regular and shiny.', 'milestone', 'ch_vivillon_collector', 1, '🦋', '#f0abfc', 440),
  ('spinda-collector', 'Spinda Collector', 'Collect every Spinda pattern, regular and shiny.', 'milestone', 'ch_spinda_collector', 1, '🌀', '#fb923c', 450)
on conflict (slug) do nothing;
