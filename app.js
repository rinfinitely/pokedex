/**
 * pokedex.world — Pokémon GO collection tracker
 * Data: pokemon_catalog.json + background.json + unreleased_data.json
 * Accounts / per-user progress sync / global chat: Supabase (see README + supabase.sql)
 * Without Supabase configured, runs in local-only guest mode.
 */

const CATALOG_JSON = 'pokemon_catalog.json';
const BG_JSON = 'background.json';
const UNRELEASED_JSON = 'unreleased_data.json';

const CFG = window.POKEDEX_CONFIG || {};
const EMAIL_DOMAIN = CFG.EMAIL_DOMAIN || 'users.pokedex.world';
const LEGACY_PROGRESS_KEY = 'pokedex-world-v1';
const PROGRESS_PREFIX = 'pokedex-world-v2:';   // + user id, or "guest"
const UI_KEY = 'pokedex-world-ui-v1';

const BG_BASE = {
  location: 'https://raw.githubusercontent.com/rinfinitely/pokedex.world/main/backgrounds/location/',
  special:  'https://raw.githubusercontent.com/rinfinitely/pokedex.world/main/backgrounds/special/'
};

const TRACK_TABS = [
  { id: 'national',        label: 'National Dex',              key: 'caught',          icon: '📖',   shiny: false, mode: 'pokemon' },
  { id: 'shiny',           label: 'Shiny National Dex',        key: 'shiny',           icon: '✨',   shiny: true,  mode: 'pokemon' },
  { id: 'lucky',           label: 'Lucky',                     key: 'lucky',           icon: '🍀',   shiny: false, mode: 'pokemon' },
  { id: 'shinyLucky',      label: 'Shiny Lucky',               key: 'shinyLucky',      icon: '✨🍀', shiny: true,  mode: 'pokemon' },
  { id: 'xxl',             label: 'XXL',                       key: 'xxl',             icon: '🐘',   shiny: false, mode: 'pokemon' },
  { id: 'shinyXxl',        label: 'Shiny XXL',                 key: 'shinyXxl',        icon: '✨🐘', shiny: true,  mode: 'pokemon' },
  { id: 'xxs',             label: 'XXS',                       key: 'xxs',             icon: '🐭',   shiny: false, mode: 'pokemon' },
  { id: 'shinyXxs',        label: 'Shiny XXS',                 key: 'shinyXxs',        icon: '✨🐭', shiny: true,  mode: 'pokemon' },
  { id: 'locationBg',      label: 'Location Background',       key: 'locationBg',      icon: '🌍',   shiny: false, mode: 'background', bgType: 'location' },
  { id: 'shinyLocationBg', label: 'Shiny Location Background', key: 'shinyLocationBg', icon: '✨🌍', shiny: true,  mode: 'background', bgType: 'location' },
  { id: 'specialBg',       label: 'Special Background',        key: 'specialBg',       icon: '❄️',   shiny: false, mode: 'background', bgType: 'special' },
  { id: 'shinySpecialBg',  label: 'Shiny Special Background',  key: 'shinySpecialBg',  icon: '✨❄️', shiny: true,  mode: 'background', bgType: 'special' },
  { id: 'dynamax',         label: 'Dynamax',                   key: 'dynamax',         icon: '⚡',   shiny: false, mode: 'pokemon' },
  { id: 'shinyDynamax',    label: 'Shiny Dynamax',             key: 'shinyDynamax',    icon: '✨⚡', shiny: true,  mode: 'pokemon' },
  { id: 'gigantamax',      label: 'Gigantamax',                key: 'gigantamax',      icon: '👑',   shiny: false, mode: 'pokemon' },
  { id: 'shinyGigantamax', label: 'Shiny Gigantamax',          key: 'shinyGigantamax', icon: '✨👑', shiny: true,  mode: 'pokemon' },
  { id: 'mega',            label: 'Mega',                      key: 'mega',            icon: '💫',   shiny: false, mode: 'pokemon' },
  { id: 'shinyMega',       label: 'Shiny Mega',                key: 'shinyMega',       icon: '✨💫', shiny: true,  mode: 'pokemon' },
  { id: 'shadow',          label: 'Shadow',                    key: 'shadow',          icon: '🌑',   shiny: false, mode: 'pokemon' },
  { id: 'shinyShadow',     label: 'Shiny Shadow',              key: 'shinyShadow',     icon: '✨🌑', shiny: true,  mode: 'pokemon' },
  { id: 'purified',        label: 'Purified',                  key: 'purified',        icon: '💜',   shiny: false, mode: 'pokemon' },
  { id: 'shinyPurified',   label: 'Shiny Purified',            key: 'shinyPurified',   icon: '✨💜', shiny: true,  mode: 'pokemon' },
  { id: 'perfect',         label: '100%',                      key: 'perfect',         icon: '💯',   shiny: false, mode: 'pokemon' },
  { id: 'shinyPerfect',    label: 'Shiny 100%',                key: 'shinyPerfect',    icon: '✨💯', shiny: true,  mode: 'pokemon' },
  { id: 'nundo',           label: '0%',                        key: 'nundo',           icon: '0️⃣',   shiny: false, mode: 'pokemon' },
  { id: 'shinyNundo',      label: 'Shiny 0%',                  key: 'shinyNundo',      icon: '✨0️⃣', shiny: true,  mode: 'pokemon' },
  { id: 'costume',         label: 'Costume',                   key: 'costume',         icon: '🎭',   shiny: false, mode: 'pokemon' },
  { id: 'shinyCostume',    label: 'Shiny Costume',             key: 'shinyCostume',    icon: '✨🎭', shiny: true,  mode: 'pokemon' },
  { id: 'form',            label: 'Forms',                     key: 'form',            icon: '🔄',   shiny: false, mode: 'pokemon' },
  { id: 'shinyForm',       label: 'Shiny Forms',               key: 'shinyForm',       icon: '✨🔄', shiny: true,  mode: 'pokemon' },
  { id: 'unreleased',      label: 'Unreleased',                key: 'unreleased',      icon: '🔒',   shiny: false, mode: 'unreleased' },
  { id: 'shinyUnreleased', label: 'Unreleased Shiny',          key: 'shinyUnreleased', icon: '✨🔒', shiny: true,  mode: 'unreleased' },
];

// ---------- State ----------
let allPokemon = [];
let unreleasedList = [];
let backgrounds = { location: [], special: [] };
let byFilename = {};
let dataLoaded = false;

let progress = {};            // { [itemId]: { [tabKey]: true } }
let currentUser = null;       // Supabase user, or null for guest
let sb = null;                // Supabase client (null when not configured)

let currentTab = 'national';
let searchQuery = '';
let genFilter = 'all';
let missingOnly = false;
let selectedBackground = null;

const $ = (id) => document.getElementById(id);

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function imgUrl(u) { return u ? String(u).replace(/ /g, '%20') : ''; }
function lsGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } }

// ---------- Data loading ----------

async function loadData() {
  if (dataLoaded) return;
  const statusEl = $('status');
  statusEl.classList.remove('hidden');
  try {
    const [pokeRes, bgRes, urRes] = await Promise.all([fetch(CATALOG_JSON), fetch(BG_JSON), fetch(UNRELEASED_JSON)]);
    if (!pokeRes.ok) throw new Error(`Catalog HTTP ${pokeRes.status}`);
    if (!bgRes.ok) throw new Error(`Backgrounds HTTP ${bgRes.status}`);

    const catalog = await pokeRes.json();
    const bgRaw = await bgRes.json();
    unreleasedList = urRes.ok ? await urRes.json() : [];

    allPokemon = catalog.map(p => ({
      ...p,
      isMega: !!p.isMega, isGmax: !!p.isGmax, isCostume: !!p.isCostume,
      isRegional: !!p.isRegional, isForm: !!p.isForm,
      types: p.types || [],
    }));
    byFilename = {};
    for (const p of allPokemon) {
      if (p.filename) byFilename[p.filename] = p;
      if (p.shinyFilename) byFilename[p.shinyFilename] = p;
    }
    backgrounds = processBackgrounds(bgRaw);
    dataLoaded = true;
    statusEl.classList.add('hidden');
    renderTrackTabs();
    renderGrid();
    updateProgress();
  } catch (err) {
    console.error(err);
    statusEl.innerHTML = `
      <p class="text-red-400 font-medium">Failed to load data</p>
      <p class="text-sm mt-1">${escapeHtml(err.message)}</p>
      <p class="text-xs mt-1 text-slate-500">Open the site through a web server (not file://).</p>
      <button onclick="location.reload()" class="mt-4 px-4 py-2 bg-indigo-600 rounded-lg text-sm">Retry</button>`;
  }
}

function processBackgrounds(raw) {
  const location = [], special = [];
  for (const [key, sprites] of Object.entries(raw)) {
    const isSpecial = key.startsWith('Special/');
    const isLocation = key.startsWith('Location/');
    if (!isSpecial && !isLocation) continue;
    const file = key.split('/').pop();
    const folder = isSpecial ? 'special' : 'location';
    const entry = {
      id: key,
      name: file.replace(/\.png$/i, '').replace(/_/g, ' '),
      file,
      imageUrl: BG_BASE[folder] + encodeURIComponent(file),
      pokemonSprites: Array.isArray(sprites) ? sprites : [],
      type: folder,
    };
    (isSpecial ? special : location).push(entry);
  }
  special.sort((a, b) => a.name.localeCompare(b.name));
  location.sort((a, b) => a.name.localeCompare(b.name));
  return { location, special };
}

// ---------- Progress storage (per user, synced via Supabase) ----------

let progressDirty = false;     // local changes not yet confirmed on the server
let progressVer = 0;           // bumps on every change
let pushTimer = null;
let pushing = false;
let lastRemoteStamp = null;

function cacheKey() { return PROGRESS_PREFIX + (currentUser ? currentUser.id : 'guest'); }

function writeCache() {
  lsSet(cacheKey(), JSON.stringify({ data: progress, dirty: progressDirty, ts: Date.now() }));
}
function readCache() {
  try { return JSON.parse(lsGet(cacheKey()) || 'null'); } catch { return null; }
}
function sanitizeProgress(obj) {
  const out = {};
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
  for (const [id, flags] of Object.entries(obj)) {
    if (!flags || typeof flags !== 'object') continue;
    const clean = {};
    for (const [k, v] of Object.entries(flags)) if (v === true) clean[k] = true;
    if (Object.keys(clean).length) out[id] = clean;
  }
  return out;
}
function readLegacy() {
  try { return sanitizeProgress(JSON.parse(lsGet(LEGACY_PROGRESS_KEY) || '{}')); } catch { return {}; }
}

function setSync(state) {
  const el = $('syncStatus');
  if (!el) return;
  const map = {
    saving: ['Saving…', 'text-slate-500'],
    saved: ['✓ Synced', 'text-emerald-400'],
    offline: ['⚠ Offline — will retry', 'text-amber-400'],
    local: ['Saved on this device only', 'text-slate-500'],
  };
  const [txt, cls] = map[state] || ['', ''];
  el.textContent = txt;
  el.className = 'text-[11px] hidden sm:inline ' + cls;
}

async function loadProgress() {
  progress = {};
  progressDirty = false;
  lastRemoteStamp = null;
  const cache = readCache();

  if (!currentUser) {
    progress = sanitizeProgress(cache?.data);
    if (!Object.keys(progress).length) progress = readLegacy();   // adopt pre-accounts data
    setSync('local');
    return;
  }

  let remote = null, failed = false;
  try {
    const { data, error } = await sb.from('progress').select('data, updated_at').eq('user_id', currentUser.id).maybeSingle();
    if (error) throw error;
    remote = data;
  } catch (e) { console.warn('progress load failed', e); failed = true; }

  if (cache?.dirty) {
    // Unsynced local edits from last time win and get pushed.
    progress = sanitizeProgress(cache.data);
    progressDirty = true;
    lastRemoteStamp = remote?.updated_at || null;
  } else if (remote) {
    progress = sanitizeProgress(remote.data);
    lastRemoteStamp = remote.updated_at;
  } else {
    // New account (or offline first load): start from local cache, or adopt legacy data
    progress = sanitizeProgress(cache?.data);
    if (!Object.keys(progress).length && !failed) {
      let guest = {};
      try { guest = sanitizeProgress(JSON.parse(lsGet(PROGRESS_PREFIX + 'guest') || 'null')?.data); } catch {}
      progress = Object.keys(guest).length ? guest : readLegacy();   // adopt guest / pre-accounts progress
    }
    progressDirty = !failed && Object.keys(progress).length > 0;
  }
  writeCache();
  if (progressDirty || failed) schedulePush(failed ? 5000 : 0); else setSync('saved');
}

function markChanged() {
  progressVer++;
  progressDirty = true;
  writeCache();
  if (currentUser) { setSync('saving'); schedulePush(800); }
  document.dispatchEvent(new Event('pdx:progress'));
}

function schedulePush(delay) {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(pushProgress, delay);
}

async function pushProgress() {
  if (!currentUser || !sb || !progressDirty) return;
  if (pushing) { schedulePush(300); return; }
  pushing = true;
  const ver = progressVer;
  const stamp = new Date().toISOString();
  try {
    const { error } = await sb.from('progress').upsert({ user_id: currentUser.id, data: progress, updated_at: stamp });
    if (error) throw error;
    lastRemoteStamp = stamp;
    if (ver === progressVer) { progressDirty = false; writeCache(); setSync('saved'); }
    else schedulePush(200);
  } catch (e) {
    console.warn('progress save failed', e);
    setSync('offline');
    schedulePush(10000);
  } finally { pushing = false; }
}

// Pick up changes made on another device when the tab regains focus
async function refreshFromServer() {
  if (!currentUser || !sb || progressDirty || pushing || !dataLoaded) return;
  try {
    const { data } = await sb.from('progress').select('data, updated_at').eq('user_id', currentUser.id).maybeSingle();
    if (data && data.updated_at !== lastRemoteStamp && !progressDirty) {
      progress = sanitizeProgress(data.data);
      lastRemoteStamp = data.updated_at;
      writeCache();
      renderGrid(); updateProgress();
    }
  } catch {}
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refreshFromServer();
  else if (progressDirty) pushProgress();
});
window.addEventListener('pagehide', () => { if (progressDirty) pushProgress(); });

function getStatus(id, key) { return !!(progress[id] && progress[id][key]); }
function toggleStatus(id, key) {
  if (!progress[id]) progress[id] = {};
  const now = !progress[id][key];
  if (now) progress[id][key] = true;
  else { delete progress[id][key]; if (!Object.keys(progress[id]).length) delete progress[id]; }
  markChanged();
  return now;
}

// ---------- UI preferences ----------
function saveUi() { lsSet(UI_KEY, JSON.stringify({ tab: currentTab, gen: genFilter, missing: missingOnly })); }
function loadUi() {
  try {
    const u = JSON.parse(lsGet(UI_KEY) || '{}');
    if (TRACK_TABS.some(t => t.id === u.tab)) currentTab = u.tab;
    if (/^([1-9]|all)$/.test(u.gen)) genFilter = u.gen;
    missingOnly = !!u.missing;
  } catch {}
  $('genFilter').value = genFilter;
  $('missingOnly').checked = missingOnly;
}

// ---------- Item lists ----------

function currentTabMeta() { return TRACK_TABS.find(t => t.id === currentTab) || TRACK_TABS[0]; }

// Which catalog entries make sense for each tab
function eligible(p, tab) {
  const kind = tab.key.replace(/^shiny/, '').toLowerCase();
  switch (kind) {
    case 'mega': return p.isMega;
    case 'gigantamax': return p.isGmax;
    case 'costume': return p.isCostume;
    case 'form': return p.isRegional || p.isMega || p.isGmax;
    case 'dynamax': case 'shadow': case 'purified': return !p.isMega && !p.isGmax && !p.isCostume;
    case 'lucky': case 'xxl': case 'xxs': case 'perfect': case 'nundo': return !p.isMega && !p.isGmax;
    default: return true;
  }
}

function matchesSearch(p) {
  if (!searchQuery) return true;
  const q = searchQuery.toLowerCase();
  return p.name.toLowerCase().includes(q) || String(p.dexNr).includes(q) || (p.id || '').toLowerCase().includes(q);
}

// All items of a tab; `withFilters` applies search/generation (and "missing only" when asked)
function tabItems(tab, { filters = false, missing = false } = {}) {
  let list;
  if (tab.mode === 'background') list = tab.bgType === 'special' ? backgrounds.special : backgrounds.location;
  else if (tab.mode === 'unreleased') list = unreleasedList;
  else list = allPokemon.filter(p => eligible(p, tab));

  if (filters) {
    if (tab.mode === 'background') {
      const q = searchQuery.toLowerCase();
      if (q) list = list.filter(b => b.name.toLowerCase().includes(q) || b.file.toLowerCase().includes(q));
    } else {
      list = list.filter(matchesSearch);
      if (genFilter !== 'all' && tab.mode === 'pokemon') list = list.filter(p => String(p.generation) === genFilter);
    }
  }
  if (missing) list = list.filter(p => !getStatus(p.id, tab.key));
  return list;
}

function backgroundPokemon(bg) {
  const seen = new Set(), pokes = [];
  for (const fname of (bg.pokemonSprites || [])) {
    const base = fname.replace('.s.icon.png', '.icon.png');
    if (seen.has(base)) continue;
    seen.add(base);

    let p = byFilename[base] || byFilename[fname];
    if (!p) {
      const m = base.match(/^(pm\d+)\./);
      const baseP = m ? byFilename[m[1] + '.icon.png'] : null;
      const formM = base.match(/\.f([^.]+)/) || base.match(/\.c([^.]+)/);
      const formLabel = formM ? formM[1].replace(/_/g, ' ') : null;
      if (baseP) {
        p = { ...baseP, id: 'bgpoke_' + base, filename: base, formLabel: formLabel || baseP.formLabel,
              name: formLabel ? `${baseP.baseName} (${formLabel})` : baseP.name };
      } else {
        const dex = parseInt((base.match(/^pm(\d+)/) || [])[1] || '0', 10);
        p = { id: 'bgpoke_' + base, name: formLabel ? `#${dex} (${formLabel})` : `#${dex}`, baseName: `#${dex}`,
              formLabel, dexNr: dex, filename: base, image: null, shinyImage: null, types: [],
              generation: dex <= 151 ? 1 : dex <= 251 ? 2 : dex <= 386 ? 3 : dex <= 493 ? 4 : dex <= 649 ? 5 : dex <= 721 ? 6 : dex <= 809 ? 7 : dex <= 905 ? 8 : 9 };
      }
    }
    pokes.push({ p, entryId: bg.id + '::' + base });
  }
  return pokes;
}

// ---------- Render ----------

function renderTrackTabs() {
  $('trackTabs').innerHTML = TRACK_TABS.map(t => `
    <button type="button" role="tab" aria-selected="${t.id === currentTab}" data-tab="${t.id}"
      class="tab-btn flex-shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium ${t.id === currentTab ? 'active' : 'bg-slate-800/50 text-slate-400'}">
      <span class="opacity-90 mr-1" aria-hidden="true">${t.icon}</span>${escapeHtml(t.label)}<span class="tab-pct" data-tabpct="${t.id}"></span>
    </button>`).join('');
  updateTabPcts();
}

function updateTabPcts() {
  if (!dataLoaded) return;
  for (const t of TRACK_TABS) {
    const el = document.querySelector(`[data-tabpct="${t.id}"]`);
    if (!el) continue;
    const items = tabItems(t);
    let n = 0;
    for (const it of items) if (getStatus(it.id, t.key)) n++;
    el.textContent = items.length ? Math.floor((n / items.length) * 100) + '%' : '';
  }
}

function setTab(id) {
  if (id === currentTab) return;
  currentTab = id;
  selectedBackground = null;
  saveUi();
  renderTrackTabs();
  renderGrid();
  updateProgress();
  window.scrollTo({ top: 0 });
}

function emptyState() {
  return `<div class="col-span-full py-20 text-center text-slate-500">
    <p class="text-lg">No items match the current filters.</p>
    <p class="text-sm mt-1">Try changing search or filters.</p></div>`;
}

function renderGrid() {
  if (!dataLoaded) return;
  const tab = currentTabMeta();
  const grid = $('grid');
  if (tab.mode !== 'background') selectedBackground = null;

  if (tab.mode === 'background') {
    if (selectedBackground) renderBackgroundDetail(grid, tab, selectedBackground);
    else renderBackgroundGrid(grid, tab);
  } else {
    renderPokemonGrid(grid, tab);
  }
}

function pokeCard(p, entryId, tab, { eager = false } = {}) {
  const caught = getStatus(entryId, tab.key);
  const img = imgUrl((tab.shiny && p.shinyImage) ? p.shinyImage : p.image);
  const name = escapeHtml(p.name);
  return `
    <button type="button" class="poke-card relative"
      data-id="${escapeHtml(entryId)}" aria-pressed="${caught}" title="${name} (#${p.dexNr})">
      <span class="poke-dex">#${p.dexNr}</span>
      <span class="chk absolute top-2 right-2 z-[1]" aria-hidden="true">✓</span>
      <div class="poke-sprite">
        ${img ? `<img src="${img}" alt="" loading="lazy" decoding="async" onerror="this.style.display='none'" />`
              : `<div style="width:40%;height:40%;border-radius:9999px;background:#334155"></div>`}
      </div>
      <div class="poke-name"><span>${name}</span></div>
    </button>`;
}

function renderPokemonGrid(grid, tab) {
  const list = tabItems(tab, { filters: true, missing: missingOnly });
  grid.className = 'dex-grid';
  if (!list.length) { grid.innerHTML = emptyState(); return; }
  grid.innerHTML = list.map(p => pokeCard(p, p.id, tab)).join('');
}

function bgCard(bg, tab) {
  const caught = getStatus(bg.id, tab.key);
  const total = backgroundPokemon(bg).length;
  return `
    <div class="bg-card relative rounded-2xl bg-slate-800/70 border border-slate-700/50 hover:border-slate-500 cursor-pointer"
      role="button" tabindex="0" data-id="${escapeHtml(bg.id)}" data-caught="${caught}" title="${escapeHtml(bg.name)}">
      <div class="bg-preview">
        <img src="${bg.imageUrl}" alt="" loading="lazy"
          onerror="this.parentElement.innerHTML='<div class=&quot;text-slate-600 text-xs p-4 text-center&quot;>No preview</div>'" />
      </div>
      <button type="button" class="chk absolute top-2.5 right-2.5 z-[1]" data-bg-toggle="${escapeHtml(bg.id)}" aria-pressed="${caught}"
        aria-label="Mark ${escapeHtml(bg.name)} as collected">✓</button>
      <div class="bg-body">
        <p class="bg-title text-slate-100">${escapeHtml(bg.name)}</p>
        <div class="bg-footer">
          <span class="bg-count">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
              <circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/>
            </svg>
            ${total}
          </span>
        </div>
      </div>
    </div>`;
}

function renderBackgroundGrid(grid, tab) {
  const list = tabItems(tab, { filters: true, missing: missingOnly });
  grid.className = 'bg-grid';
  if (!list.length) { grid.innerHTML = emptyState(); return; }
  grid.innerHTML = list.map(bg => bgCard(bg, tab)).join('');
}

function renderBackgroundDetail(grid, tab, bg) {
  let pokes = backgroundPokemon(bg);
  if (searchQuery) pokes = pokes.filter(({ p }) => matchesSearch(p));
  grid.className = '';
  const caughtBg = getStatus(bg.id, tab.key);
  const header = `
    <div class="mb-4 flex flex-wrap items-center gap-3">
      <button type="button" id="bgBackBtn" class="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-600 text-sm hover:bg-slate-700">← Back</button>
      <div class="flex-1 min-w-0">
        <div class="font-semibold truncate">${escapeHtml(bg.name)}</div>
        <div class="text-xs text-slate-400">${pokes.length} Pokémon</div>
      </div>
      <button type="button" data-bg-toggle="${escapeHtml(bg.id)}" aria-pressed="${caughtBg}"
        class="bg-detail-toggle px-3 py-1.5 rounded-lg border text-sm ${caughtBg ? 'bg-emerald-600 border-emerald-500' : 'bg-slate-800 border-slate-600 hover:bg-slate-700'}">
        ${caughtBg ? '✓ Background collected' : 'Mark background collected'}</button>
    </div>`;
  if (!pokes.length) { grid.innerHTML = header + emptyState(); return; }

  const cards = pokes.map(({ p, entryId }) => {
    const caught = getStatus(entryId, tab.key);
    const img = imgUrl((tab.shiny && p.shinyImage) ? p.shinyImage : p.image);
    return `
      <button type="button" class="poke-card relative flex flex-col rounded-2xl bg-slate-900/90 border border-slate-700/60 overflow-hidden text-left"
        data-id="${escapeHtml(entryId)}" aria-pressed="${caught}" title="${escapeHtml(p.name)}">
        <div class="flex items-center justify-between px-3 pt-2.5 text-[10px] text-slate-400">
          <span class="font-mono">#${p.dexNr}</span>
          <span class="inline-flex items-center gap-1"><span class="text-slate-500">GEN ${p.generation || '?'}</span><span class="chk" aria-hidden="true">✓</span></span>
        </div>
        <div class="mx-3 mt-2 mb-2 rounded-xl overflow-hidden aspect-[5/4] bg-slate-900 relative">
          <img src="${bg.imageUrl}" class="absolute inset-0 w-full h-full object-cover object-top opacity-90" alt="" loading="lazy" />
          ${img ? `<img src="${img}" alt="" class="relative z-10 w-full h-full object-contain p-1.5 sm:p-2 sprite-hq scale-125" loading="lazy" decoding="async" onerror="this.style.display='none'" />` : ''}
        </div>
        <div class="px-2.5 pb-2.5">
          <div class="text-base font-semibold leading-tight truncate">${escapeHtml(p.baseName || p.name)}</div>
          <div class="text-[10px] text-slate-400 mt-0.5 truncate">${escapeHtml(p.formLabel || bg.name)}</div>
        </div>
      </button>`;
  }).join('');
  grid.innerHTML = header + `<div class="detail-grid">${cards}</div>`;
}

// One delegated handler for every card (instead of one listener per card)
function onGridActivate(e) {
  const tab = currentTabMeta();

  if (e.target.closest('#bgBackBtn')) {
    selectedBackground = null; renderGrid(); updateProgress(); return;
  }
  const bgToggle = e.target.closest('[data-bg-toggle]');
  if (bgToggle) {
    e.stopPropagation();
    const id = bgToggle.dataset.bgToggle;
    const now = toggleStatus(id, tab.key);
    if (selectedBackground) { renderGrid(); }
    else {
      bgToggle.setAttribute('aria-pressed', now);
      const card = bgToggle.closest('.bg-card');
      if (card) card.dataset.caught = now;
    }
    afterToggle();
    return;
  }
  const card = e.target.closest('[data-id]');
  if (!card) return;

  if (card.classList.contains('bg-card')) {
    selectedBackground = (tab.bgType === 'special' ? backgrounds.special : backgrounds.location).find(b => b.id === card.dataset.id) || null;
    renderGrid(); updateProgress(); window.scrollTo({ top: 0 });
    return;
  }
  const now = toggleStatus(card.dataset.id, tab.key);
  card.setAttribute('aria-pressed', now);
  afterToggle();
}

function afterToggle() { updateProgress(); updateTabPcts(); }

function updateProgress() {
  if (!dataLoaded) return;
  const tab = currentTabMeta();
  let total = 0, caught = 0, label = tab.label;

  if (selectedBackground && tab.mode === 'background') {
    const pokes = backgroundPokemon(selectedBackground);
    total = pokes.length;
    caught = pokes.filter(({ entryId }) => getStatus(entryId, tab.key)).length;
    label = selectedBackground.name;
  } else {
    const items = tabItems(tab, { filters: true });
    total = items.length;
    caught = items.filter(it => getStatus(it.id, tab.key)).length;
  }
  const pct = total ? Math.round((caught / total) * 100) : 0;
  $('progressLabel').textContent = label;
  $('progressText').textContent = `${caught} / ${total}`;
  $('progressPct').textContent = `${pct}%`;
  $('progressBar').style.width = pct + '%';
}

function showToast(msg) {
  const el = $('toast');
  el.innerHTML = `<div class="toast px-4 py-2.5 rounded-xl bg-slate-800 border border-slate-600 shadow-2xl text-sm font-medium max-w-xs">${escapeHtml(msg)}</div>`;
  el.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), 2200);
}

// ---------- Export / Import / Reset ----------

function exportData() {
  const blob = new Blob([JSON.stringify({ version: 2, site: 'pokedex.world', progress, exportedAt: new Date().toISOString() }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `pokedex-world-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('Backup exported');
}

function importData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!data || typeof data.progress !== 'object' || Array.isArray(data.progress)) return showToast('Invalid backup file');
      const clean = sanitizeProgress(data.progress);
      const n = Object.keys(clean).length;
      if (!confirm(`Replace your current progress with this backup (${n} tracked items)?`)) return;
      progress = clean;
      markChanged();
      renderGrid(); updateProgress(); updateTabPcts();
      showToast('Backup imported');
    } catch { showToast('Could not parse file'); }
  };
  reader.readAsText(file);
}

function resetProgress() {
  if (!confirm('Clear ALL tracked progress for every tab? This cannot be undone (export a backup first if unsure).')) return;
  progress = {};
  markChanged();
  renderGrid(); updateProgress(); updateTabPcts();
  showToast('Progress reset');
}

// ---------- Chat (Supabase realtime) ----------

let chatChannel = null;
let chatMsgs = [];
const chatIds = new Set();

function chatTime(iso) {
  try { return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); } catch { return ''; }
}
function renderChat() {
  const box = $('chatMessages');
  if (!chatMsgs.length) { box.innerHTML = `<div class="text-center text-xs text-slate-500 py-8">No messages yet. Say hi!</div>`; return; }
  const stick = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  box.innerHTML = chatMsgs.map(m => `
    <div>
      <div class="flex items-baseline gap-1.5">
        <a href="/u/${encodeURIComponent(m.username || '')}" data-link class="text-xs font-semibold hover:underline ${currentUser && m.user_id === currentUser.id ? 'text-emerald-300' : 'text-indigo-300'}">${escapeHtml(m.username || 'Trainer')}</a>
        <span class="text-[9px] text-slate-600">${chatTime(m.created_at)}</span>
        <span class="ml-auto flex gap-1 chat-actions">
          ${currentUser && m.user_id !== currentUser.id ? `<button type="button" data-chat-report="${m.id}" title="Report" aria-label="Report message" class="text-[10px] text-slate-600 hover:text-amber-400">⚑</button>` : ''}
          ${window.PDX && PDX.isStaff ? `<button type="button" data-chat-del="${m.id}" title="Delete" aria-label="Delete message" class="text-[10px] text-slate-600 hover:text-red-400">🗑</button>` : ''}
        </span>
      </div>
      <div class="text-sm text-slate-200 break-words">${escapeHtml(m.text)}</div>
    </div>`).join('');
  if (stick) box.scrollTop = box.scrollHeight;
}
function addChatMsg(m) {
  if (chatIds.has(m.id)) return;
  chatIds.add(m.id);
  chatMsgs.push(m);
  if (chatMsgs.length > 200) chatMsgs.shift();
}
async function startChat() {
  stopChat();
  if (!sb || !currentUser) return;
  $('chatPanel').classList.remove('hidden');
  $('btnChatToggle').classList.remove('hidden');
  try {
    const { data, error } = await sb.from('chat_messages').select('*').order('created_at', { ascending: false }).limit(100);
    if (error) throw error;
    (data || []).reverse().forEach(addChatMsg);
  } catch (e) { console.warn('chat load failed', e); }
  renderChat();
  $('chatMessages').scrollTop = $('chatMessages').scrollHeight;
  chatChannel = sb.channel('public:chat_messages')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, payload => { addChatMsg(payload.new); renderChat(); })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'chat_messages' }, payload => {
      const id = payload.old && payload.old.id;
      chatMsgs = chatMsgs.filter(m => m.id !== id); chatIds.delete(id); renderChat();
    })
    .subscribe();
}
function stopChat() {
  if (chatChannel && sb) { try { sb.removeChannel(chatChannel); } catch {} }
  chatChannel = null;
  chatMsgs = []; chatIds.clear();
  $('chatPanel').classList.add('hidden');
  $('chatPanel').classList.remove('open');
  $('btnChatToggle').classList.add('hidden');
}
async function sendChat(e) {
  e.preventDefault();
  const input = $('chatInput');
  const text = input.value.trim();
  if (!text || !sb || !currentUser) return;
  input.value = '';
  const { data, error } = await sb.from('chat_messages').insert({ text }).select().single();
  if (error) {
    input.value = text;
    showToast(/too fast/i.test(error.message) ? 'Slow down a little' : 'Message failed to send');
    return;
  }
  addChatMsg(data); renderChat();
}

// ---------- Auth ----------

const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
const toEmail = (u) => `${u.toLowerCase()}@${EMAIL_DOMAIN}`;

function authMessage(error) {
  const m = (error && error.message) || String(error);
  if (/invalid login/i.test(m)) return 'Wrong username or password';
  if (/already (been )?registered|already exists/i.test(m)) return 'That username is already taken';
  if (/rate limit|too many/i.test(m)) return 'Too many attempts — wait a minute and try again';
  if (/password.*(short|least|characters)/i.test(m)) return 'Password must be at least 6 characters';
  if (/signups? (are )?disabled/i.test(m)) return 'New sign-ups are disabled on this server';
  if (/failed to fetch|network/i.test(m)) return 'Network error — check your connection';
  return m;
}

function showAuthMsg(err, info) {
  const e = $('authError'), i = $('authInfo');
  e.textContent = err || ''; e.classList.toggle('hidden', !err);
  i.textContent = info || ''; i.classList.toggle('hidden', !info);
}

function showGate() {
  $('authGate').classList.remove('hidden');
  $('appShell').classList.add('hidden');
}

async function enterApp(user) {
  currentUser = user;      // null => guest
  selectedBackground = null;
  await loadProgress();
  // Optional modules (social.js, ...) can veto entry, e.g. banned accounts
  for (const fn of PDX_HOOKS.beforeEnter) { if ((await fn(user)) === false) return; }
  $('authGate').classList.add('hidden');
  $('appShell').classList.remove('hidden');
  $('currentUser').textContent = user ? (user.user_metadata?.username || 'Trainer') : 'Guest';
  $('btnLogout').textContent = user ? 'Log out' : (sb ? 'Log in' : '');
  $('btnLogout').classList.toggle('hidden', !user && !sb);
  if (user) startChat(); else stopChat();
  if (dataLoaded) { renderTrackTabs(); renderGrid(); updateProgress(); }
  else await loadData();
  for (const fn of PDX_HOOKS.afterEnter) { try { await fn(user); } catch (e) { console.error(e); } }
}

function leaveToGate() {
  if (!currentUser) return;
  clearTimeout(pushTimer);
  currentUser = null;
  progress = {};
  stopChat();
  for (const fn of PDX_HOOKS.onLeave) { try { fn(); } catch (e) { console.error(e); } }
  showGate();
}

async function handleLogout() {
  if (!currentUser) { showAuthMsg('', ''); showGate(); return; }     // guest -> log in
  if (progressDirty) await pushProgress();
  await sb.auth.signOut();                                          // listener returns us to the gate
}

function setBusy(btn, busy, label) { btn.disabled = busy; btn.textContent = busy ? 'Please wait…' : label; }

async function submitLogin(e) {
  e.preventDefault();
  const btn = $('authLoginBtn');
  showAuthMsg('');
  const username = $('loginUser').value.trim(), password = $('loginPass').value;
  if (!USERNAME_RE.test(username)) return showAuthMsg('Wrong username or password');
  setBusy(btn, true);
  try {
    const { data, error } = await sb.auth.signInWithPassword({ email: toEmail(username), password });
    if (error) throw error;
    $('loginPass').value = '';
    await enterApp(data.user);
  } catch (err) { showAuthMsg(authMessage(err)); }
  setBusy(btn, false, 'Log in');
}

async function submitRegister(e) {
  e.preventDefault();
  const btn = $('authRegisterBtn');
  showAuthMsg('');
  const username = $('regUser').value.trim(), p1 = $('regPass').value, p2 = $('regPass2').value;
  if (!USERNAME_RE.test(username)) return showAuthMsg('Username must be 3–20 letters, numbers or underscores');
  if (p1.length < 6) return showAuthMsg('Password must be at least 6 characters');
  if (p1 !== p2) return showAuthMsg('Passwords do not match');
  setBusy(btn, true);
  try {
    const { data, error } = await sb.auth.signUp({ email: toEmail(username), password: p1, options: { data: { username } } });
    if (error) throw error;
    // Supabase hides duplicate emails when confirmation is on: an empty identities list means "already registered"
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw new Error('already registered');
    if (!data.session) throw new Error('Sign-ups need "Confirm email" turned OFF in the Supabase dashboard (see README).');
    $('regPass').value = ''; $('regPass2').value = '';
    await enterApp(data.user);
  } catch (err) { showAuthMsg(authMessage(err)); }
  setBusy(btn, false, 'Create account');
}

function initAuthUi() {
  const login = $('authLoginForm'), reg = $('authRegisterForm');
  const act = ['bg-indigo-600', 'text-white'];
  $('authTabLogin').addEventListener('click', () => {
    login.classList.remove('hidden'); reg.classList.add('hidden');
    $('authTabLogin').classList.add(...act); $('authTabRegister').classList.remove(...act); showAuthMsg('');
  });
  $('authTabRegister').addEventListener('click', () => {
    reg.classList.remove('hidden'); login.classList.add('hidden');
    $('authTabRegister').classList.add(...act); $('authTabLogin').classList.remove(...act); showAuthMsg('');
  });
  login.addEventListener('submit', submitLogin);
  reg.addEventListener('submit', submitRegister);
  $('authGuestBtn').addEventListener('click', () => enterApp(null));
  $('btnLogout').addEventListener('click', handleLogout);
}

// ---------- Events ----------

function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

function initEvents() {
  $('trackTabs').addEventListener('click', e => {
    const b = e.target.closest('[data-tab]');
    if (b) setTab(b.dataset.tab);
  });
  const grid = $('grid');
  grid.addEventListener('click', onGridActivate);
  grid.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('bg-card')) { e.preventDefault(); onGridActivate(e); }
  });

  const refresh = () => { renderGrid(); updateProgress(); };
  $('search').addEventListener('input', debounce(e => { searchQuery = e.target.value.trim(); refresh(); }, 180));
  $('genFilter').addEventListener('change', e => { genFilter = e.target.value; saveUi(); refresh(); });
  $('missingOnly').addEventListener('change', e => { missingOnly = e.target.checked; saveUi(); refresh(); });

  const menu = $('menuPanel'), menuBtn = $('btnMenu');
  const closeMenu = () => { menu.classList.add('hidden'); menuBtn.setAttribute('aria-expanded', 'false'); };
  menuBtn.addEventListener('click', e => { e.stopPropagation(); const open = menu.classList.toggle('hidden') === false; menuBtn.setAttribute('aria-expanded', open); });
  document.addEventListener('click', e => { if (!menu.contains(e.target)) closeMenu(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
  $('btnExport').addEventListener('click', () => { closeMenu(); exportData(); });
  $('btnImport').addEventListener('click', () => { closeMenu(); $('importFile').click(); });
  $('btnReset').addEventListener('click', () => { closeMenu(); resetProgress(); });
  $('importFile').addEventListener('change', e => { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ''; });

  $('chatForm').addEventListener('submit', sendChat);
  $('btnChatToggle').addEventListener('click', () => $('chatPanel').classList.toggle('open'));
  $('chatClose').addEventListener('click', () => $('chatPanel').classList.remove('open'));
}

// ---------- Boot ----------

async function boot() {
  loadUi();
  initEvents();
  initAuthUi();

  const configured = CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && window.supabase;
  if (configured) {
    sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true },
    });
    sb.auth.onAuthStateChange((event) => {
      // Fires when the user logs out, or the session expires/gets revoked
      if (event === 'SIGNED_OUT') setTimeout(leaveToGate, 0);
    });
    // Accounts are required — no guest tracking when Supabase is configured
    $('authGuestBtn').classList.add('hidden');
    const { data } = await sb.auth.getSession();
    if (data.session) { await enterApp(data.session.user); return; }
    showGate();
  } else {
    if (CFG.SUPABASE_URL && !window.supabase) console.warn('Supabase library failed to load; running in guest mode.');
    // Local-only mode (no Supabase): allow guest and auto-enter
    $('authGuestBtn').classList.remove('hidden');
    $('authGuestBtn').click();
  }
}

// ---------- Bridge for the optional modules (social.js, trading.js, admin.js) ----------
const PDX_HOOKS = { beforeEnter: [], afterEnter: [], onLeave: [] };
window.PDX = {
  hooks: PDX_HOOKS,
  $, escapeHtml, imgUrl, showToast, lsGet, lsSet, debounce,
  isStaff: false,
  get sb() { return sb; },
  get user() { return currentUser; },
  get progress() { return progress; },
  get allPokemon() { return allPokemon; },
  get dataLoaded() { return dataLoaded; },
  get supabaseConfigured() { return !!sb; },
  openLogin() { showAuthMsg('', ''); showGate(); },
  refreshChat() { renderChat(); },
  chatMsg(id) { return chatMsgs.find(m => m.id === id); },
  async dataReady() { while (!dataLoaded) await new Promise(r => setTimeout(r, 60)); },
};

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

// Deferred scripts all run before DOMContentLoaded, so every module has registered its hooks by then
if (document.readyState === 'complete') boot();
else document.addEventListener('DOMContentLoaded', boot);
