/* site-extras.js — changelog, status, quiz, seasonal theme, trade history, scam report */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const P = () => window.PDX || null;
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  json(k, d) { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch { return d; } },
  save(k, v) { store.set(k, JSON.stringify(v)); }
};

function modal(html) {
  const back = document.createElement('div');
  back.className = 'cmpModal';
  back.innerHTML = `<div class="cmpSheet panel siteExtraSheet">${html}</div>`;
  document.body.appendChild(back);
  back.addEventListener('click', e => { if (e.target === back || e.target.closest('[data-close]')) back.remove(); });
  return back;
}

/* ========== Changelog ========== */
const CHANGELOG = [
  { d: '2026-12-06', items: [
    'Friend dex compare on profiles',
    'Interactive trade cost calculator',
    'Dex quick filters (missing shiny/shadow/lucky…)',
    'Chat reactions, presence dots, @mention autocomplete',
    'Regionals checklist',
    'Profile level, title, timezone, languages, privacy toggles',
    'OLED + Focus mode',
    'Gen completion rings',
    'Event quick-add presets',
  ]},
  { d: '2026-12-05', items: [
    'Suggestion board with upvotes/downvotes',
    'Trading costs table redesign',
    'Clan pages and role tools',
    'Background card scaling fixes',
    'Form/costume names from filenames',
  ]},
  { d: '2026-12-03', items: [
    'Cloud dex sync',
    'Matches Mutual / I Have / I Want',
    'Global chat, DMs, staff chat',
    'Social profiles, badges, Patreon goal bar',
  ]},
];

function openChangelog() {
  modal(`<div class="xhead"><div><b>📜 Changelog</b><div class="muted">What shipped recently</div></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    ${CHANGELOG.map(b => `<div class="clBlock"><h3>${esc(b.d)}</h3><ul>${b.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join('')}`);
}

/* ========== Status page ========== */
async function openStatus() {
  const back = modal(`<div class="xhead"><div><b>📡 Status</b><div class="muted">Live checks</div></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <div id="stBody" class="stBody"><div class="empty small"><i class="spin"></i> Checking…</div></div>`);
  const rows = [];
  const add = (name, ok, detail) => rows.push(`<div class="stRow ${ok ? 'ok' : 'bad'}"><b>${esc(name)}</b><span>${ok ? 'OK' : 'Issue'}</span><small>${esc(detail || '')}</small></div>`);
  add('Site UI', true, 'This page loaded');
  try {
    const sb = window.__pdxSb || window.PDX_SB;
    if (!sb) add('Supabase client', false, 'Not connected');
    else {
      const t0 = performance.now();
      const { error } = await sb.from('trainer_cards').select('user_id').limit(1);
      add('Supabase API', !error, error ? error.message : `${Math.round(performance.now() - t0)}ms`);
      try {
        const { data: { session } } = await sb.auth.getSession();
        add('Auth session', true, session ? 'Signed in' : 'Guest');
      } catch (e) { add('Auth session', false, e.message || String(e)); }
    }
  } catch (e) { add('Supabase', false, e.message || String(e)); }
  add('Chat script', !!(window.PDX_OPEN_PROFILE || document.getElementById('chat')), document.getElementById('chat') ? 'Panel present' : 'No #chat');
  add('Dex data', !!(P() && P().pokemon && P().pokemon.length), P() && P().pokemon ? `${P().pokemon.length} species` : 'Not ready');
  const el = back.querySelector('#stBody');
  if (el) el.innerHTML = rows.join('');
}

/* ========== Who's that Pokémon quiz ========== */
function openQuiz() {
  const p = P();
  if (!p || !p.pokemon || !p.pokemon.length) return alert('Dex still loading…');
  let score = 0, round = 0, total = 10;
  const back = modal(`<div class="xhead"><div><b>❓ Who's that Pokémon?</b><div class="muted">Guess from the silhouette</div></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <div id="quizBody"></div>`);

  function pick() {
    const id = 1 + Math.floor(Math.random() * Math.min(1025, p.pokemon.length));
    return { id, name: p.pokemon[id - 1] && p.pokemon[id - 1].name };
  }
  function sprite(id) {
    // use site sprite path conventions if available
    try {
      if (p.spriteUrl) return p.spriteUrl(id, false);
    } catch {}
    return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;
  }
  function next() {
    if (round >= total) {
      back.querySelector('#quizBody').innerHTML = `<div class="quizDone"><b>Score: ${score}/${total}</b>
        <button type="button" class="xbtn" id="quizAgain">Play again</button></div>`;
      back.querySelector('#quizAgain').onclick = () => { score = 0; round = 0; next(); };
      return;
    }
    round++;
    const ans = pick();
    // 3 decoys
    const opts = new Set([ans.name]);
    while (opts.size < 4) {
      const d = pick();
      if (d.name) opts.add(d.name);
    }
    const list = [...opts].sort(() => Math.random() - 0.5);
    const body = back.querySelector('#quizBody');
    body.innerHTML = `
      <div class="quizRound muted">Round ${round}/${total}</div>
      <div class="quizSil"><img src="${esc(sprite(ans.id))}" alt="" class="sil" draggable="false"></div>
      <div class="quizOpts">${list.map(n => `<button type="button" class="xbtn quizOpt" data-n="${esc(n)}">${esc(n)}</button>`).join('')}</div>
      <div class="quizFb muted" id="quizFb"></div>`;
    body.querySelectorAll('.quizOpt').forEach(b => {
      b.onclick = () => {
        const ok = b.dataset.n === ans.name;
        if (ok) score++;
        body.querySelector('#quizFb').textContent = ok ? 'Correct!' : `It was ${ans.name}`;
        body.querySelector('.sil').classList.add('reveal');
        body.querySelectorAll('.quizOpt').forEach(x => { x.disabled = true; if (x.dataset.n === ans.name) x.classList.add('ok'); });
        setTimeout(next, 900);
      };
    });
  }
  next();
}

/* ========== Seasonal themes ========== */
const SEASONS = [
  { id: '', label: 'Default' },
  { id: 'halloween', label: 'Halloween' },
  { id: 'holiday', label: 'Holiday' },
  { id: 'spring', label: 'Spring' },
  { id: 'summer', label: 'Summer' },
];
function applySeason() {
  const id = store.get('pdx.season') || '';
  document.body.classList.remove('season-halloween', 'season-holiday', 'season-spring', 'season-summer');
  if (id) document.body.classList.add('season-' + id);
}
function openSeasonPicker() {
  const cur = store.get('pdx.season') || '';
  const back = modal(`<div class="xhead"><div><b>🎨 Seasonal theme</b></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <div class="seasonPick">${SEASONS.map(s =>
      `<button type="button" class="xbtn seasonBtn ${cur === s.id ? 'on' : ''}" data-s="${esc(s.id)}">${esc(s.label)}</button>`
    ).join('')}</div>`);
  back.querySelectorAll('[data-s]').forEach(b => {
    b.onclick = () => {
      store.set('pdx.season', b.dataset.s || '');
      applySeason();
      back.remove();
    };
  });
}
applySeason();

/* ========== Trade history (local log) ========== */
function tradeHistory() {
  return store.json('pdx.tradeHistory', []);
}
function logTrade(entry) {
  const list = tradeHistory();
  list.unshift({ ...entry, at: Date.now() });
  store.save('pdx.tradeHistory', list.slice(0, 100));
}
function openTradeHistory() {
  const list = tradeHistory();
  modal(`<div class="xhead"><div><b>📒 Trade history</b><div class="muted">Saved on this device</div></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <form id="thAdd" class="thAdd">
      <input name="partner" maxlength="40" placeholder="Partner username" required>
      <input name="gave" maxlength="80" placeholder="You gave" required>
      <input name="got" maxlength="80" placeholder="You got" required>
      <button class="xbtn" type="submit">Add</button>
    </form>
    <div class="thList">${list.length ? list.map((t, i) =>
      `<div class="thRow"><b>@${esc(t.partner)}</b><span>Gave ${esc(t.gave)} → got ${esc(t.got)}</span>
        <small>${new Date(t.at).toLocaleString()}</small>
        <button type="button" class="xbtn sm" data-rm="${i}">✕</button></div>`
    ).join('') : '<div class="empty small">No trades logged yet.</div>'}</div>`);
  const form = document.getElementById('thAdd');
  if (form) form.onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(form);
    logTrade({ partner: fd.get('partner'), gave: fd.get('gave'), got: fd.get('got') });
    document.querySelector('.cmpModal')?.remove();
    openTradeHistory();
  };
  document.querySelectorAll('[data-rm]').forEach(b => {
    b.onclick = () => {
      const list = tradeHistory();
      list.splice(+b.dataset.rm, 1);
      store.save('pdx.tradeHistory', list);
      document.querySelector('.cmpModal')?.remove();
      openTradeHistory();
    };
  });
}
window.PDX_LOG_TRADE = logTrade;

/* ========== Scam report ========== */
function openScamReport() {
  const back = modal(`<div class="xhead"><div><b>🚨 Report trade scam</b><div class="muted">Staff will review. Include evidence links if you can.</div></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <form id="scamForm" class="scamForm">
      <label>Username<input name="username" maxlength="40" required placeholder="Who scammed you?"></label>
      <label>What happened<textarea name="body" rows="4" maxlength="1000" required placeholder="Describe the trade / scam"></textarea></label>
      <label>Evidence URL (optional)<input name="url" maxlength="300" placeholder="https://…"></label>
      <button class="xbtn primary" type="submit">Submit report</button>
    </form>
    <p class="muted" style="margin-top:10px;font-size:12px">For urgent help, also post in Staff chat or Discord.</p>`);
  const form = back.querySelector('#scamForm');
  form.onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(form);
    const username = String(fd.get('username') || '').trim();
    const body = String(fd.get('body') || '').trim();
    const url = String(fd.get('url') || '').trim();
    const sb = window.__pdxSb || window.PDX_SB;
    if (!sb) { alert('Not connected'); return; }
    try {
      const { data: { session } } = await sb.auth.getSession();
      if (!session) { alert('Log in first'); return; }
      // Try reports table; fall back to messages to staff note
      const payload = {
        reporter_id: session.user.id,
        target_username: username,
        reason: 'trade_scam',
        body: body + (url ? '\n\nEvidence: ' + url : ''),
        created_at: new Date().toISOString()
      };
      let error = null;
      const r1 = await sb.from('reports').insert({
        reporter_id: payload.reporter_id,
        reason: payload.reason,
        body: `@${username}: ${payload.body}`,
        target_username: username
      });
      error = r1.error;
      if (error && /column|schema|does not exist/i.test(error.message || '')) {
        const r2 = await sb.from('reports').insert({
          user_id: payload.reporter_id,
          reason: payload.body.slice(0, 500),
          kind: 'scam'
        });
        error = r2.error;
      }
      if (error) {
        // last resort: local store + toast
        const local = store.json('pdx.scamReports', []);
        local.unshift(payload);
        store.save('pdx.scamReports', local.slice(0, 20));
        alert('Saved locally (reports table needs setup): ' + (error.message || ''));
      } else {
        alert('Report submitted. Thank you.');
      }
      back.remove();
    } catch (err) {
      alert(err.message || String(err));
    }
  };
}

/* ========== Nav buttons ========== */
function ensureNav() {
  if ($('#siteExtraNav')) return;
  const tools = document.querySelector('#viewbar .viewtools') || $('#viewbar');
  if (!tools) return;
  const wrap = document.createElement('span');
  wrap.id = 'siteExtraNav';
  wrap.className = 'siteExtraNav';
  wrap.innerHTML = `
    <button type="button" class="viewbtn" id="btnQuiz" title="Who's that Pokémon?">❓ Quiz</button>
    <button type="button" class="viewbtn" id="btnSeason" title="Seasonal theme">🎨</button>
    <button type="button" class="viewbtn" id="btnTrades" title="Trade history">📒</button>
    <button type="button" class="viewbtn" id="btnScam" title="Report scam">🚨</button>
    <button type="button" class="viewbtn" id="btnStatus" title="Status">📡</button>
    <button type="button" class="viewbtn" id="btnLog" title="Changelog">📜</button>`;
  tools.insertBefore(wrap, tools.firstChild);
  $('#btnQuiz').onclick = openQuiz;
  $('#btnSeason').onclick = openSeasonPicker;
  $('#btnTrades').onclick = openTradeHistory;
  $('#btnScam').onclick = openScamReport;
  $('#btnStatus').onclick = openStatus;
  $('#btnLog').onclick = openChangelog;
}
document.addEventListener('DOMContentLoaded', ensureNav);
setTimeout(ensureNav, 600);
setTimeout(ensureNav, 2000);

window.PDX_CHANGELOG = openChangelog;
window.PDX_STATUS = openStatus;
window.PDX_QUIZ = openQuiz;
})();
