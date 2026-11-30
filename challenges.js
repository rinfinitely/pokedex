/* challenges.js — achievement challenges (Pokémon Master, Unown Collector, region masters, variant masters …).
   Loads after extras.js and BEFORE features.js (features.js reads window.PDX_CH to award the badges).

   How it fits together
   - Every challenge has a metric id "ch_<id>". Its progress is {cur, target}, worked out from your Pokédex data.
   - A badge in the `badges` table with metric = "ch_<id>" is awarded automatically when cur >= target
     (features.js → checkMilestones). Run supabase/challenge-badges.sql once to create those badges.
   - Form collections (Unown, Vivillon, Spinda) are ticked in the "Form trackers" section on the Community page.
     They are saved on the species entry as form_<name> / shiny_form_<name>, so they sync to the cloud like everything else. */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const P = () => window.PDX || null;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n || 0).toLocaleString();

/* ---------------------------------------------------------------------------------------------
   Catalog. Edit freely: add a row here AND a matching badge row (see challenge-badges.sql).
   calc(c) returns { cur, target } where c = context from ctx() below.
   --------------------------------------------------------------------------------------------- */
const REGIONS = [
  ['kanto', 'Kanto', 1, 151, '🌿', '#6fcf97'], ['johto', 'Johto', 152, 251, '🔔', '#f4c96b'], ['hoenn', 'Hoenn', 252, 386, '🌊', '#4f9dff'],
  ['sinnoh', 'Sinnoh', 387, 493, '❄️', '#9db4ff'], ['unova', 'Unova', 494, 649, '🗽', '#cbd5e1'], ['kalos', 'Kalos', 650, 721, '🗼', '#d28bff'],
  ['alola', 'Alola', 722, 809, '🌴', '#ff9f43'], ['galar_hisui', 'Galar & Hisui', 810, 905, '⚔️', '#ff6b6b'], ['paldea', 'Paldea', 906, 1025, '🍇', '#b36bff']
];
const TABS = ['shadow', 'purified', 'lucky', 'perfect', 'mega', 'dynamax', 'gigantamax', 'xxl', 'xxs', 'regional'];

/* species challenges: count released species that have `key` ticked (optionally filtered) */
const species = (key, filter) => c => {
  const l = c.rel.filter(p => !filter || filter(c, p));
  return { cur: l.filter(p => has(c, p.id, key)).length, target: l.length };
};
const tab = t => c => { const r = c.tabs[t]; return r ? { cur: r.own, target: r.tot } : { cur: 0, target: 0 }; };

/* form collections: every GO form of one species (normal, and optionally shiny) */
const formKey = (it, sh) => (sh ? 'shiny_form_' : 'form_') + String(it.label).toLowerCase().replace(/[^a-z0-9]+/g, '_');
const formKeys = (c, id, shiny) => {
  const keys = c.p.formStems(id, false).map(it => formKey(it, false));
  if (shiny) c.p.formStems(id, true).forEach(it => keys.push(formKey(it, true)));
  return keys;
};
const forms = (id, shiny) => c => { const k = formKeys(c, id, shiny); return { cur: k.filter(x => has(c, id, x)).length, target: k.length }; };

const DEFS = [
  /* ---- Dex mastery ---- */
  { id: 'pokemon_master', cat: 'Dex mastery', name: 'Pokémon Master', emoji: '🏆', color: '#ffd23f', desc: 'Register every released Pokémon in the base Pokédex. Shinies, forms and costumes don’t count.', calc: species('caught') },
  { id: 'shiny_pokemon_master', cat: 'Dex mastery', name: 'Shiny Pokémon Master', emoji: '✨', color: '#ffe27a', desc: 'Register the shiny of every released Pokémon that has one.', calc: species('shiny', (c, p) => (c.IMG.byId.get(p.id) || []).some(it => it.s)) },
  { id: 'legend_keeper', cat: 'Dex mastery', name: 'Legend Keeper', emoji: '🐉', color: '#b36bff', desc: 'Register every released Legendary, Mythical and Ultra Beast.', calc: species('caught', (c, p) => c.p.isLeg(p.id)) },
  ...REGIONS.map(([k, name, lo, hi, emoji, color]) => ({ id: 'region_' + k, cat: 'Region masters', name: name + ' Master', emoji, color, desc: `Register every released Pokémon from ${name} (#${lo}–${hi}).`, calc: species('caught', (c, p) => p.id >= lo && p.id <= hi) })),
  /* ---- Variant masters (use the same card totals as the Track tabs) ---- */
  { id: 'shadow_master', cat: 'Variant masters', name: 'Shadow Master', emoji: '🌑', color: '#8b5cf6', desc: 'Tick every card on the Shadow tab.', calc: tab('shadow') },
  { id: 'purified_master', cat: 'Variant masters', name: 'Purification Master', emoji: '💧', color: '#60d5ff', desc: 'Tick every card on the Purified tab.', calc: tab('purified') },
  { id: 'lucky_master', cat: 'Variant masters', name: 'Lucky Master', emoji: '🍀', color: '#f4c96b', desc: 'Tick every card on the Lucky tab.', calc: tab('lucky') },
  { id: 'hundo_master', cat: 'Variant masters', name: 'Hundo Master', emoji: '💯', color: '#ff6b6b', desc: 'Tick every card on the 100% (Hundo) tab.', calc: tab('perfect') },
  { id: 'mega_master', cat: 'Variant masters', name: 'Mega Master', emoji: '🧬', color: '#ff9f43', desc: 'Tick every card on the Mega tab.', calc: tab('mega') },
  { id: 'dynamax_master', cat: 'Variant masters', name: 'Dynamax Master', emoji: '🔴', color: '#ff4d6d', desc: 'Tick every card on the Dynamax tab.', calc: tab('dynamax') },
  { id: 'gigantamax_master', cat: 'Variant masters', name: 'Gigantamax Master', emoji: '🌋', color: '#e11d48', desc: 'Tick every card on the Gigantamax tab.', calc: tab('gigantamax') },
  { id: 'xxl_master', cat: 'Variant masters', name: 'XXL Master', emoji: '🦣', color: '#4fd1c5', desc: 'Tick every card on the XXL tab.', calc: tab('xxl') },
  { id: 'xxs_master', cat: 'Variant masters', name: 'XXS Master', emoji: '🐜', color: '#f687b3', desc: 'Tick every card on the XXS tab.', calc: tab('xxs') },
  { id: 'regional_master', cat: 'Variant masters', name: 'Regional Form Master', emoji: '🗺️', color: '#34d399', desc: 'Tick every card on the Regional forms tab (Alolan, Galarian, Hisuian, Paldean).', calc: tab('regional') },
  /* ---- Form collections (tracked in the Form trackers section) ---- */
  { id: 'unown_scholar', cat: 'Form collections', name: 'Unown Scholar', emoji: '📖', color: '#a78bfa', sp: 201, desc: 'Collect every regular Unown form (A–Z, ! and ?).', calc: forms(201, false) },
  { id: 'unown_collector', cat: 'Form collections', name: 'Unown Collector', emoji: '🔤', color: '#7c3aed', sp: 201, desc: 'Collect every Unown form in both regular and shiny — all 56.', calc: forms(201, true) },
  { id: 'vivillon_collector', cat: 'Form collections', name: 'Vivillon Collector', emoji: '🦋', color: '#f0abfc', sp: 666, desc: 'Collect every Vivillon pattern, regular and shiny.', calc: forms(666, true) },
  { id: 'spinda_collector', cat: 'Form collections', name: 'Spinda Collector', emoji: '🌀', color: '#fb923c', sp: 327, desc: 'Collect every Spinda pattern, regular and shiny.', calc: forms(327, true) }
];
/* species that get a tracker grid in the "Form trackers" section */
const TRACKERS = [{ id: 201, name: 'Unown' }, { id: 666, name: 'Vivillon' }, { id: 327, name: 'Spinda' }];

/* ---------------------------------------------------------------------------------------------
   Progress engine (cached for ~2 s; any Pokédex change invalidates it)
   --------------------------------------------------------------------------------------------- */
const has = (c, id, key) => { const e = c.d[id] || c.d[String(id)]; return !!(e && e[key] === true); };
function ctx() {
  const p = P();
  if (!p || !p.pokemon || !p.pokemon.length || !p.IMG || !p.IMG.idx.size) return null;
  const rel = p.pokemon.filter(x => !p.isUnreleased(x));
  if (!rel.length) return null;
  let tabs = {};
  try { tabs = p.tabTotals(TABS).per || {}; } catch {}
  return { p, rel, d: p.data || {}, IMG: p.IMG, tabs };
}
let cache = null, dirty = true;
function all() {
  if (cache && !dirty && Date.now() - cache.t < 2000) return cache.v;
  const c = ctx(), v = {};
  for (const d of DEFS) {
    let r = { cur: 0, target: 0, pending: true };
    if (c) { try { const x = d.calc(c); if (x && x.target > 0) r = { cur: x.cur, target: x.target, pending: false }; } catch {} }
    v['ch_' + d.id] = r;
  }
  cache = { t: Date.now(), v }; dirty = false;
  return v;
}
const progress = metric => all()[metric] || { cur: 0, target: 0, pending: true };
const done = metric => { const r = progress(metric); return !r.pending && r.target > 0 && r.cur >= r.target; };
function values() { const o = {}, v = all(); for (const k in v) o[k] = v[k].cur; return o; }
const METRIC = {};
for (const d of DEFS) METRIC['ch_' + d.id] = ['Challenge: ' + d.name, () => d.desc];

/* ---------------------------------------------------------------------------------------------
   UI (Community page → #chPanel)
   --------------------------------------------------------------------------------------------- */
const UI = { filter: 'all', open: new Set(), tries: 0 };
const ticked = (id, key) => { const p = P(), e = p && p.data && (p.data[id] || p.data[String(id)]); return !!(e && e[key] === true); };

function card(d) {
  const r = progress('ch_' + d.id), ok = !r.pending && r.cur >= r.target, pct = r.pending ? 0 : Math.min(100, r.cur / r.target * 100);
  return `<div class="chCard ${ok ? 'done' : ''}" style="--bc:${esc(d.color)}">
    <span class="chEmoji">${esc(d.emoji)}</span>
    <div class="chBody"><div class="chTop"><b>${esc(d.name)}</b><span>${r.pending ? '…' : `${fmt(r.cur)} / ${fmt(r.target)}`}</span></div>
      <div class="muted chDesc">${esc(d.desc)}</div>
      <div class="progress"><i style="width:${pct.toFixed(1)}%"></i></div>
      ${ok ? '<div class="chOk">✓ Complete — badge earned</div>' : (d.sp ? `<button type="button" class="chLink" data-chopen="${d.sp}">Open ${esc((TRACKERS.find(t => t.id === d.sp) || {}).name || 'tracker')} tracker ↓</button>` : '')}
    </div></div>`;
}
function tracker(t, c) {
  const p = c.p, norm = p.formStems(t.id, false), sh = new Map(p.formStems(t.id, true).map(it => [it.label, it]));
  if (!norm.length) return '';
  const nOn = norm.filter(it => ticked(t.id, formKey(it, false))).length, sOn = [...sh.values()].filter(it => ticked(t.id, formKey(it, true))).length;
  const src = (it, s) => { try { return [p.spriteSrc(it.stem, s), ...(p.spriteSrcFb ? p.spriteSrcFb(it.stem, s) : [])]; } catch { return []; } };
  const img = (it, s) => { const u = src(it, s); return u.length ? `<img class="chImg" loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="" src="${esc(u[0])}" data-fb="${esc(u.slice(1).join('|'))}">` : ''; };
  return `<details class="chTracker" data-sp="${t.id}" ${UI.open.has(t.id) ? 'open' : ''}><summary><b>${esc(t.name)}</b>
      <span class="muted">${nOn} / ${norm.length} regular${sh.size ? ` · ✨ ${sOn} / ${sh.size}` : ''}</span></summary>
    <div class="chBulk"><button type="button" class="xbtn" data-chall="${t.id}|n">${nOn === norm.length ? 'Clear regular' : 'Tick all regular'}</button>
      ${sh.size ? `<button type="button" class="xbtn" data-chall="${t.id}|s">${sOn === sh.size ? 'Clear shiny' : 'Tick all shiny'}</button>` : ''}</div>
    <div class="chTiles">${norm.map(it => {
      const kn = formKey(it, false), s = sh.get(it.label), ks = s ? formKey(s, true) : '';
      return `<div class="chTile"><div class="chPic">${img(it, false)}</div><b title="${esc(it.label)}">${esc(it.label.replace(/ /g, '\u00a0'))}</b>
        <div class="chBtns"><button type="button" class="chTick ${ticked(t.id, kn) ? 'on' : ''}" data-chk="${t.id}|${esc(kn)}" title="Regular ${esc(it.label)}" aria-pressed="${ticked(t.id, kn)}">✓</button>
        ${s ? `<button type="button" class="chTick sh ${ticked(t.id, ks) ? 'on' : ''}" data-chk="${t.id}|${esc(ks)}" title="Shiny ${esc(it.label)}" aria-pressed="${ticked(t.id, ks)}">✨</button>` : ''}</div></div>`;
    }).join('')}</div></details>`;
}
function html() {
  const c = ctx(), v = all();
  const rows = DEFS.map(d => ({ d, r: v['ch_' + d.id] })), nDone = rows.filter(x => !x.r.pending && x.r.cur >= x.r.target).length;
  const show = x => UI.filter === 'all' || (UI.filter === 'done') === (!x.r.pending && x.r.cur >= x.r.target);
  const cats = [...new Set(DEFS.map(d => d.cat))];
  const body = cats.map(cat => {
    const l = rows.filter(x => x.d.cat === cat && show(x));
    return l.length ? `<h4 class="chCat">${esc(cat)}</h4><div class="chGrid">${l.map(x => card(x.d)).join('')}</div>` : '';
  }).join('') || '<div class="empty small">Nothing here yet.</div>';
  const trackers = c ? TRACKERS.map(t => tracker(t, c)).join('') : '';
  return `<div class="panel" id="chPanelInner"><div class="xhead"><div><b>🎖️ Achievement challenges</b>
      <div class="muted">${c ? `${nDone} of ${DEFS.length} completed. ` : 'Loading your Pokédex… '}Finish a challenge and its badge is added to your Badges tab automatically.</div></div>
      <div class="xseg" id="chFilter">${[['all', 'All'], ['todo', 'To do'], ['done', 'Done']].map(([k, n]) => `<button type="button" data-chf="${k}" class="${UI.filter === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
    ${body}
    ${trackers ? `<h4 class="chCat" id="chTrackers">Form trackers</h4><div class="muted chDesc" style="margin-bottom:8px">Tick each form you own. ✓ is the regular form, ✨ is the shiny.</div>${trackers}` : ''}</div>`;
}
function render() {
  const host = $('#chPanel'); if (!host) return;
  host.innerHTML = html();
  if (!ctx() && UI.tries++ < 20) setTimeout(() => { dirty = true; if ($('#chPanel')) render(); }, 1000);   // Pokédex / sprite list still loading
}

/* events */
document.addEventListener('pdx:dex', () => { dirty = true; if (document.body.dataset.view === 'community') render(); });
document.addEventListener('click', e => {
  const t = e.target; if (!t || !t.closest) return;
  const f = t.closest('[data-chf]'); if (f) { UI.filter = f.dataset.chf; return render(); }
  const o = t.closest('[data-chopen]'); if (o) {
    UI.open.add(+o.dataset.chopen); render();
    const d = $(`.chTracker[data-sp="${o.dataset.chopen}"]`); if (d) d.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  const k = t.closest('[data-chk]'); if (k) {
    const [id, key] = k.dataset.chk.split('|'), p = P(); if (!p || !p.save) return;
    const en = p.entry(+id); en[key] = !en[key]; p.save(); return;
  }
  const a = t.closest('[data-chall]'); if (a) {
    const [id, which] = a.dataset.chall.split('|'), p = P(); if (!p || !p.save) return;
    const sh = which === 's', list = p.formStems(+id, sh).map(it => formKey(it, sh)), en = p.entry(+id), allOn = list.every(x => en[x] === true);
    list.forEach(x => { en[x] = !allOn; }); p.save();
  }
});
document.addEventListener('toggle', e => {      // remember which trackers are open across re-renders
  const d = e.target; if (!d || !d.classList || !d.classList.contains('chTracker')) return;
  d.open ? UI.open.add(+d.dataset.sp) : UI.open.delete(+d.dataset.sp);
}, true);
document.addEventListener('error', e => {       // sprite fallbacks (other folders, same file)
  const i = e.target; if (!i || i.tagName !== 'IMG' || !i.classList.contains('chImg')) return;
  const fb = (i.dataset.fb || '').split('|').filter(Boolean);
  if (fb.length) { i.dataset.fb = fb.slice(1).join('|'); i.src = fb[0]; } else i.style.visibility = 'hidden';
}, true);

window.PDX_CH = { defs: DEFS, METRIC, progress, done, values, html, render };
})();
