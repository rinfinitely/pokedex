/* trader.js — server-verified trader program (UI). All tier logic lives in trader.sql; this file only
   records/confirms trades through RPCs and paints the tier next to names. A tier can't be set from the browser. */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sb = () => window.PDX_SB || window.__pdxSb || null;
const T = (s, ...a) => (window.PDX_I18N ? window.PDX_I18N.t(s, ...a) : s.replace(/\{(\d+)\}/g, (_, i) => a[+i]));
const toast = m => (window.PDX_TOAST ? window.PDX_TOAST(m) : window.toast && window.toast(m));
const me = () => window.PDX_USER || null;

const TIERS = {
  none:   { icon: '',   label: 'Not verified yet', need: [5, 3] },
  bronze: { icon: '🥉', label: 'Bronze', need: [15, 8] },
  silver: { icon: '🥈', label: 'Silver', need: [40, 20] },
  gold:   { icon: '🏅', label: 'Gold',   need: null },
};
const NEXT = { none: 'bronze', bronze: 'silver', silver: 'gold' };
const REQ = { bronze: [5, 3], silver: [15, 8], gold: [40, 20] };   // [counted trades, different partners] — mirrors trader.sql

/* ---------- status cache (used for flair next to names) ---------- */
const tierCache = new Map();       // user id -> status row | null
let inflight = null; const want = new Set();
function fetchTiers(ids) {
  ids.forEach(id => { if (!tierCache.has(id)) want.add(id); });
  if (!want.size || inflight || !sb()) return;
  inflight = setTimeout(async () => {
    inflight = null;
    const batch = [...want].slice(0, 200); batch.forEach(i => want.delete(i));
    try {
      const { data } = await sb().from('trader_status').select('user_id,tier,completed,partners,revoked').in('user_id', batch);
      batch.forEach(i => tierCache.set(i, null));
      (data || []).forEach(r => tierCache.set(r.user_id, r));
    } catch { batch.forEach(i => tierCache.set(i, null)); }
    paintFlair();
    if (want.size) fetchTiers([]);
  }, 150);
}

function badgeEl(row) {
  const s = document.createElement('span');
  s.className = 'vtBadge vt-' + row.tier; s.textContent = TIERS[row.tier].icon;
  s.title = `${T('Verified trader')} · ${TIERS[row.tier].label} (${row.completed} / ${row.partners})`;
  s.setAttribute('data-vt', row.tier);
  return s;
}
function paintFlair() {
  /* chat rows */
  const ids = [];
  $$('#chatLog .cmsg[data-uid]').forEach(row => ids.push(row.dataset.uid));
  $$('.profileName[data-uid]').forEach(el => ids.push(el.dataset.uid));
  const mine = me() && me().id; if (mine) ids.push(mine);
  const need = ids.filter(id => id && !tierCache.has(id));
  if (need.length) fetchTiers([...new Set(need)]);
  const put = (nameEl, uid) => {
    if (!nameEl || nameEl.dataset.vtDone === (tierCache.get(uid) || {}).tier) return;
    const row = tierCache.get(uid);
    if (nameEl.nextElementSibling && nameEl.nextElementSibling.classList.contains('vtBadge')) nameEl.nextElementSibling.remove();
    nameEl.dataset.vtDone = row ? row.tier : '';
    if (row && row.tier !== 'none') nameEl.after(badgeEl(row));
  };
  $$('#chatLog .cmsg[data-uid]').forEach(r => put($('.cname', r), r.dataset.uid));
  $$('.profileName[data-uid]').forEach(el => put(el, el.dataset.uid));
  if (mine) $$('#chatWho .chatwho-name').forEach(el => put(el, mine));
}

/* ---------- RPC helpers ---------- */
async function rpc(fn, args) {
  const { data, error } = await sb().rpc(fn, args || {});
  if (error) throw new Error(error.message || String(error));
  return data;
}
const fmtDate = d => (window.PDX_I18N ? window.PDX_I18N.date(d) : new Date(d).toLocaleDateString());

/* ---------- modal ---------- */
let back = null;
function close() { if (back) { back.remove(); back = null; } }

async function open() {
  if (!sb() || !me()) return shell(`<p class="muted">${esc(T('Sign in to record trades and earn a verified tier.'))}</p>`);
  shell('<div class="empty small">Loading…</div>');
  await refresh();
}

function shell(inner) {
  close();
  back = document.createElement('div');
  back.className = 'cmpModal';
  back.innerHTML = `<div class="cmpSheet panel vtSheet" role="dialog" aria-modal="true"><div class="xhead"><div><b>🤝 Verified trader</b>
    <div class="muted">Both trainers must confirm. Only confirmed trades count toward your tier.</div></div>
    <button type="button" class="xbtn" data-close>Close</button></div><div id="vtBody">${inner}</div></div>`;
  document.body.appendChild(back);
  back.addEventListener('click', e => { if (e.target === back || e.target.closest('[data-close]')) close(); });
  window.PDX_I18N && window.PDX_I18N.set(window.PDX_I18N.lang, { silent: true });
  return back;
}

async function refresh() {
  const uid = me().id;
  let st = null, list = [];
  try {
    const [a, b] = await Promise.all([
      sb().from('trader_status').select('*').eq('user_id', uid).maybeSingle(),
      rpc('list_my_trades'),
    ]);
    st = a.data; list = b || [];
  } catch (e) {
    const body = $('#vtBody', back);
    if (body) body.innerHTML = `<div class="empty small">${/does not exist|function|relation/i.test(e.message) ? 'The verified-trader tables aren’t installed yet — run trader.sql once in Supabase.' : esc(e.message)}</div>`;
    return;
  }
  tierCache.set(uid, st);
  const tier = (st && st.tier) || 'none';
  const nxt = NEXT[tier], need = nxt ? REQ[nxt] : null;
  const done = st ? st.completed : 0, parts = st ? st.partners : 0;
  const pct = need ? Math.min(100, Math.round(Math.min(done / need[0], parts / need[1]) * 100)) : 100;
  const incoming = list.filter(t => t.status === 'pending' && !t.mine_proposed);
  const outgoing = list.filter(t => t.status === 'pending' && t.mine_proposed);
  const hist = list.filter(t => t.status !== 'pending');

  const row = t => `<div class="vtRow" data-id="${t.id}">
      <div class="vtWho"><b>@${esc(t.other_name)}</b><small>${esc(fmtDate(t.created_at))}</small></div>
      <div class="vtSwap"><span title="${esc(T('What you gave'))}">⬆ ${esc(t.i_gave)}</span><span title="${esc(T('What you got'))}">⬇ ${esc(t.i_got)}</span></div>
      <div class="vtAct">${
        t.status === 'pending' && !t.mine_proposed ? `<button class="xbtn primary" data-act="ok">${T('Confirm')}</button><button class="xbtn" data-act="no">${T('Decline')}</button>`
        : t.status === 'pending' ? `<button class="xbtn" data-act="cancel">${T('Cancel request')}</button>`
        : t.status === 'completed' ? `<button class="xbtn ${t.my_rating === 1 ? 'on' : ''}" data-act="up" title="${esc(T('Good trade'))}">👍</button><button class="xbtn ${t.my_rating === -1 ? 'on' : ''}" data-act="down" title="${esc(T('Problem'))}">👎</button>`
        : `<small class="muted">${esc(t.status)}</small>`}</div></div>`;

  $('#vtBody', back).innerHTML = `
    <div class="vtHero vt-${tier}">
      <div class="vtIcon">${TIERS[tier].icon || '🛡️'}</div>
      <div class="vtInfo"><small>${T('Your trader status')}</small>
        <b>${tier === 'none' ? T('Not verified yet') : esc(TIERS[tier].label)}</b>
        ${st && st.revoked ? `<div class="vtWarn">Revoked by staff${st.revoked_reason ? ': ' + esc(st.revoked_reason) : ''}</div>` : ''}
        <div class="vtStats"><span>${T('Completed trades')}: <b>${done}</b></span><span>${T('Different partners')}: <b>${parts}</b></span></div>
        ${need ? `<div class="vtBar" title="${pct}%"><i style="width:${pct}%"></i></div>
          <small class="muted">${TIERS[nxt].icon} ${esc(TIERS[nxt].label)}: ${need[0]} ${T('Completed trades').toLowerCase()} · ${need[1]} ${T('Different partners').toLowerCase()}</small>` : ''}
      </div></div>

    <h4>${T('Record a trade')}</h4>
    <div class="vtForm">
      <input id="vtUser" placeholder="${esc(T('Trade partner’s username'))}" maxlength="40" autocomplete="off">
      <input id="vtGave" placeholder="${esc(T('What you gave'))}" maxlength="120">
      <input id="vtGot" placeholder="${esc(T('What you got'))}" maxlength="120">
      <button class="xbtn primary" id="vtSend" type="button">${T('Send for confirmation')}</button>
    </div>

    ${incoming.length ? `<h4>${T('Waiting for you')}</h4>${incoming.map(row).join('')}` : ''}
    ${outgoing.length ? `<h4>${T('Waiting for them')}</h4>${outgoing.map(row).join('')}` : ''}
    <h4>${T('Trade history')}</h4>
    ${hist.length ? hist.map(row).join('') : '<div class="empty small">—</div>'}`;
  window.PDX_I18N && window.PDX_I18N.set(window.PDX_I18N.lang, { silent: true });
}

async function onClick(e) {
  if (!back || !back.contains(e.target)) return;
  const send = e.target.closest('#vtSend');
  try {
    if (send) {
      const u = $('#vtUser', back).value.trim().replace(/^@/, ''), g = $('#vtGave', back).value, o = $('#vtGot', back).value;
      send.disabled = true;
      try { await rpc('propose_trade', { p_partner_username: u, p_gave: g, p_got: o }); toast(T('Trade recorded — waiting for your partner to confirm.')); }
      finally { send.disabled = false; }
      return refresh();
    }
    const btn = e.target.closest('[data-act]'); if (!btn) return;
    const id = +btn.closest('[data-id]').dataset.id, a = btn.dataset.act;
    if (a === 'ok' || a === 'no') { await rpc('respond_trade', { p_id: id, p_accept: a === 'ok' }); if (a === 'ok') toast(T('Trade confirmed.')); }
    else if (a === 'cancel') await rpc('cancel_trade', { p_id: id });
    else if (a === 'up' || a === 'down') await rpc('rate_trade', { p_id: id, p_rating: a === 'up' ? 1 : -1 });
    tierCache.delete(me().id);
    await refresh(); paintFlair();
  } catch (err) { toast(err.message); }
}
document.addEventListener('click', onClick);

/* ---------- entry points ---------- */
function ensureNav() {
  if ($('#vtNavBtn')) return;
  const tools = document.querySelector('#viewbar .viewtools') || $('#viewbar');
  if (!tools) return;
  const b = document.createElement('button');
  b.type = 'button'; b.id = 'vtNavBtn'; b.className = 'viewbtn'; b.title = 'Verified trader'; b.textContent = '🛡️';
  b.onclick = open;
  tools.insertBefore(b, tools.firstChild);
}
window.PDX_TRADER = { open, paintFlair, tier: id => (tierCache.get(id) || {}).tier || 'none' };

let t0; const obs = new MutationObserver(() => { clearTimeout(t0); t0 = setTimeout(() => { ensureNav(); paintFlair(); }, 250); });
obs.observe(document.documentElement, { childList: true, subtree: true });
document.addEventListener('DOMContentLoaded', () => { ensureNav(); paintFlair(); });
setTimeout(() => { ensureNav(); paintFlair(); }, 1200);
})();
