/* pack20.js — next ~20 want-list items in one pack */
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
function toast(m) {
  if (window.toast) return window.toast(m);
  try {
    const t = document.createElement('div'); t.className = 'xtoastmsg'; t.textContent = m;
    (document.getElementById('xToast') || document.body).appendChild(t);
    setTimeout(() => t.remove(), 2800);
  } catch {}
}
function modal(html) {
  const back = document.createElement('div');
  back.className = 'cmpModal';
  back.innerHTML = `<div class="cmpSheet panel pack20Sheet">${html}</div>`;
  document.body.appendChild(back);
  back.addEventListener('click', e => { if (e.target === back || e.target.closest('[data-close]')) back.remove(); });
  return back;
}

/* 1–3: XXL / XXS / Lucky focused counters */
function sizeLuckyPanel() {
  const p = P(); if (!p || !p.data) return null;
  let xxl = 0, xxs = 0, lucky = 0, hundo = 0, nundo = 0;
  for (let i = 1; i <= 1025; i++) {
    const d = p.data[i] || p.data[String(i)];
    if (!d) continue;
    if (d.xxl) xxl++;
    if (d.xxs) xxs++;
    if (d.lucky) lucky++;
    if (d.perfect) hundo++;
    if (d.nundo) nundo++;
  }
  return { xxl, xxs, lucky, hundo, nundo };
}
function openSizeLucky() {
  const s = sizeLuckyPanel() || { xxl: 0, xxs: 0, lucky: 0, hundo: 0, nundo: 0 };
  modal(`<div class="xhead"><div><b>📏 Size &amp; IV trophies</b></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <div class="p20Grid">
      <div class="p20Stat"><b>${s.xxl}</b><span>XXL</span></div>
      <div class="p20Stat"><b>${s.xxs}</b><span>XXS</span></div>
      <div class="p20Stat"><b>${s.lucky}</b><span>Lucky</span></div>
      <div class="p20Stat"><b>${s.hundo}</b><span>Hundo</span></div>
      <div class="p20Stat"><b>${s.nundo}</b><span>Nundo</span></div>
    </div>
    <p class="muted" style="margin-top:10px;font-size:12px">Counts use your checked XXL / XXS / Lucky / Hundo / Nundo flags on the dex.</p>`);
}

/* 4: Daily trivia */
const TRIVIA = [
  ['Which type is super-effective against Dragon?', 'Ice (also Dragon / Fairy)'],
  ['How many candies does it take to evolve Magikarp?', '400'],
  ['What friendship level unlocks Best Friends?', '90 days of interactions'],
  ['Which generation introduced Fairy type?', 'Gen 6'],
  ['What is the maximum daily remote raids (standard limit)?', '5 (can change with events)'],
  ['Which Team GO Rocket Leader specializes in Fighting?', 'Cliff'],
  ['How much buddy distance for 1 candy on most legendaries?', '20 km'],
  ['What ball is used in raids by default?', 'Premier Ball'],
  ['Which feature turns a trade Lucky automatically after Best Friends?', 'Lucky Friends'],
  ['What does XL candy help with?', 'Powering up past level 40'],
];
function openTrivia() {
  const day = Math.floor(Date.now() / 86400000);
  const [q, a] = TRIVIA[day % TRIVIA.length];
  const back = modal(`<div class="xhead"><div><b>🧠 Daily trivia</b></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <p class="p20Q">${esc(q)}</p>
    <button type="button" class="xbtn primary" id="trivReveal">Reveal answer</button>
    <p class="p20A muted" id="trivA" hidden>${esc(a)}</p>`);
  $('#trivReveal', back).onclick = () => { $('#trivA', back).hidden = false; };
}

/* 5–6: Costume quiz + Background quiz (name from list) */
function openNameQuiz(kind) {
  const p = P();
  if (!p || !p.pokemon) return toast('Dex loading…');
  let score = 0, n = 0, total = 8;
  const back = modal(`<div class="xhead"><div><b>${kind === 'bg' ? '🖼️ Background' : '🎩 Costume'} quiz</b></div>
    <button type="button" class="xbtn" data-close>Close</button></div><div id="nqBody"></div>`);
  function pickName() {
    const id = 1 + Math.floor(Math.random() * 151);
    return p.pokemon[id - 1]?.name || 'Bulbasaur';
  }
  function next() {
    if (n >= total) {
      $('#nqBody', back).innerHTML = `<div class="quizDone"><b>${score}/${total}</b><button type="button" class="xbtn" id="nqAgain">Again</button></div>`;
      $('#nqAgain', back).onclick = () => { score = 0; n = 0; next(); };
      return;
    }
    n++;
    const ans = pickName();
    const opts = new Set([ans]);
    while (opts.size < 4) opts.add(pickName());
    const list = [...opts].sort(() => Math.random() - .5);
    const hint = kind === 'bg' ? 'Which species is often associated with location backgrounds?' : 'Which species is famous for costumes in GO?';
    $('#nqBody', back).innerHTML = `<p class="muted">${esc(hint)}</p><p class="p20Q">Round ${n}: pick the species</p>
      <div class="quizOpts">${list.map(x => `<button type="button" class="xbtn quizOpt" data-n="${esc(x)}">${esc(x)}</button>`).join('')}</div>
      <div id="nqFb" class="muted"></div>`;
    $$('.quizOpt', back).forEach(b => {
      b.onclick = () => {
        const ok = b.dataset.n === ans;
        if (ok) score++;
        $('#nqFb', back).textContent = ok ? 'Nice!' : `Answer: ${ans}`;
        $$('.quizOpt', back).forEach(x => { x.disabled = true; if (x.dataset.n === ans) x.classList.add('ok'); });
        setTimeout(next, 700);
      };
    });
  }
  next();
}

/* 7: One-hand mode */
function applyOneHand() {
  document.body.classList.toggle('oneHand', store.get('pdx.oneHand') === '1');
}
function toggleOneHand() {
  store.set('pdx.oneHand', store.get('pdx.oneHand') === '1' ? '0' : '1');
  applyOneHand();
  toast(store.get('pdx.oneHand') === '1' ? 'One-hand mode on' : 'One-hand mode off');
}
applyOneHand();

/* 8: Big tap targets */
function applyBigTap() {
  document.body.classList.toggle('bigTap', store.get('pdx.bigTap') === '1');
}
function toggleBigTap() {
  store.set('pdx.bigTap', store.get('pdx.bigTap') === '1' ? '0' : '1');
  applyBigTap();
  toast(store.get('pdx.bigTap') === '1' ? 'Big taps on' : 'Big taps off');
}
applyBigTap();

/* 9: Colorblind-friendly shiny markers */
function applyCB() {
  document.body.classList.toggle('cbShiny', store.get('pdx.cbShiny') === '1');
}
function toggleCB() {
  store.set('pdx.cbShiny', store.get('pdx.cbShiny') === '1' ? '0' : '1');
  applyCB();
  toast(store.get('pdx.cbShiny') === '1' ? 'Colorblind shiny marks on' : 'Default shiny marks');
}
applyCB();

/* 10: Friend code QR on profile */
async function injectFriendQR() {
  const host = $('#profileHolder');
  if (!host || host.querySelector('.fcQR')) return;
  // find a friend code pattern 0000 0000 0000
  const text = host.textContent || '';
  const m = text.match(/\b(\d{4}\s\d{4}\s\d{4})\b/);
  if (!m) return;
  const code = m[1].replace(/\s/g, '');
  const box = document.createElement('div');
  box.className = 'fcQR';
  box.innerHTML = `<div class="muted">Friend code QR</div>
    <img alt="QR" width="140" height="140" src="https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(code)}">
    <button type="button" class="xbtn" data-copyfc="${esc(m[1])}">Copy code</button>`;
  const right = host.querySelector('#rightProfile') || host;
  right.appendChild(box);
  box.querySelector('[data-copyfc]').onclick = async () => {
    try { await navigator.clipboard.writeText(m[1]); toast('Friend code copied'); } catch { toast(m[1]); }
  };
}

/* 11: Reserved trade slots (local) */
function reserved() { return store.json('pdx.reservedTrades', []); }
function openReserved() {
  const list = reserved();
  const back = modal(`<div class="xhead"><div><b>🔒 Reserved trades</b><div class="muted">Local reminders</div></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <form id="rsvForm" class="rsvForm">
      <input name="who" maxlength="40" placeholder="Partner" required>
      <input name="what" maxlength="80" placeholder="What you’re trading" required>
      <button class="xbtn" type="submit">Reserve</button>
    </form>
    <div class="rsvList">${list.length ? list.map((r, i) =>
      `<div class="rsvRow"><b>@${esc(r.who)}</b><span>${esc(r.what)}</span>
        <button type="button" class="xbtn sm" data-i="${i}">Done</button></div>`
    ).join('') : '<div class="empty small">No reserved trades</div>'}</div>`);
  $('#rsvForm', back).onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const list = reserved();
    list.unshift({ who: fd.get('who'), what: fd.get('what'), at: Date.now() });
    store.save('pdx.reservedTrades', list.slice(0, 30));
    back.remove(); openReserved();
  };
  $$('[data-i]', back).forEach(b => b.onclick = () => {
    const list = reserved(); list.splice(+b.dataset.i, 1);
    store.save('pdx.reservedTrades', list); back.remove(); openReserved();
  });
}

/* 12: Reliable trader self-badge (local flair + profile note) */
/* 12: Reliable trader flair — superseded by the server-verified program (trader.js / trader.sql).
   The old local toggle could be switched on by anyone, so it no longer draws anything. */
function openTraderBadge() { if (window.PDX_TRADER) window.PDX_TRADER.open(); }
function paintTraderFlair() {
  document.querySelectorAll('.relFlair').forEach(el => el.remove());   // clean up flair drawn by older versions
}

/* 13: Mirror trade helper — list species on BOTH your want and offer (true mirrors) */
function openMirrorHelper() {
  const p = P();
  if (!p || !p.trade) return toast('Open Dashboard trade lists first');
  const want = new Set((p.trade.want || []).map(x => x.id + ':' + (x.v || 'normal')));
  const mirrors = (p.trade.offer || []).filter(x => want.has(x.id + ':' + (x.v || 'normal')));
  modal(`<div class="xhead"><div><b>🪞 Mirror candidates</b><div class="muted">On both your want &amp; offer lists</div></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <div class="mirList">${mirrors.length ? mirrors.map(x => {
      const name = p.tName ? p.tName(x) : ('#' + x.id);
      return `<div class="mirRow">${esc(name)}</div>`;
    }).join('') : '<div class="empty small">Add the same species to both Looking For and For Trade to see mirrors here.</div>'}</div>`);
}

/* 14: Offline recent species (cache last viewed ids) */
function trackRecentSpecies() {
  document.addEventListener('click', e => {
    const card = e.target.closest && e.target.closest('#grid .card');
    if (!card) return;
    const id = +(card.dataset.id || 0);
    if (!id) return;
    let r = store.json('pdx.recentSpecies', []);
    r = r.filter(x => x !== id);
    r.unshift(id);
    store.save('pdx.recentSpecies', r.slice(0, 30));
  });
}
function openRecentSpecies() {
  const p = P();
  const ids = store.json('pdx.recentSpecies', []);
  modal(`<div class="xhead"><div><b>🕘 Recent species</b><div class="muted">Works offline from this device</div></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <div class="mirList">${ids.length && p ? ids.map(id => {
      const n = p.pokemon && p.pokemon[id - 1];
      return `<div class="mirRow">#${id} ${esc(n ? n.name : '')}</div>`;
    }).join('') : '<div class="empty small">Click some dex cards first.</div>'}</div>`);
}
trackRecentSpecies();

/* 15: Travel wishlist */
function travelList() { return store.json('pdx.travelWish', []); }
function openTravelWish() {
  const list = travelList();
  const back = modal(`<div class="xhead"><div><b>✈️ Travel wishlist</b></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <form id="twForm" class="rsvForm">
      <input name="item" maxlength="60" placeholder="Regional / event / city" required>
      <button class="xbtn" type="submit">Add</button>
    </form>
    <div class="rsvList">${list.map((t, i) =>
      `<div class="rsvRow"><span>${esc(t)}</span><button type="button" class="xbtn sm" data-i="${i}">✕</button></div>`
    ).join('') || '<div class="empty small">Empty</div>'}</div>`);
  $('#twForm', back).onsubmit = e => {
    e.preventDefault();
    const v = new FormData(e.target).get('item');
    const list = travelList(); list.unshift(String(v));
    store.save('pdx.travelWish', list.slice(0, 40));
    back.remove(); openTravelWish();
  };
  $$('[data-i]', back).forEach(b => b.onclick = () => {
    const list = travelList(); list.splice(+b.dataset.i, 1);
    store.save('pdx.travelWish', list); back.remove(); openTravelWish();
  });
}

/* 16: Hide species (spoiler-free) */
function hiddenSpecies() { return new Set(store.json('pdx.hiddenSpecies', [])); }
function toggleHideSpecies(id) {
  const s = hiddenSpecies();
  if (s.has(id)) s.delete(id); else s.add(id);
  store.save('pdx.hiddenSpecies', [...s]);
  applyHidden();
}
function applyHidden() {
  const s = hiddenSpecies();
  $$('#grid .card').forEach(c => {
    const id = +(c.dataset.id || 0);
    c.classList.toggle('spoilerHide', s.has(id));
  });
}
document.addEventListener('contextmenu', e => {
  const card = e.target.closest && e.target.closest('#grid .card');
  if (!card) return;
  e.preventDefault();
  const id = +(card.dataset.id || 0);
  if (!id) return;
  toggleHideSpecies(id);
  toast(hiddenSpecies().has(id) ? 'Species hidden' : 'Species shown');
});

/* 17: DM request confirmation flag (local preference) */
function applyDmPref() {
  window.PDX_DM_CONFIRM = store.get('pdx.dmConfirm') === '1';
}
function toggleDmPref() {
  store.set('pdx.dmConfirm', store.get('pdx.dmConfirm') === '1' ? '0' : '1');
  applyDmPref();
  toast(window.PDX_DM_CONFIRM ? 'DM confirm on' : 'DM confirm off');
}
applyDmPref();

/* 18: Contact / staff blurb */
function openStaff() {
  modal(`<div class="xhead"><div><b>👮 Staff &amp; contact</b></div>
    <button type="button" class="xbtn" data-close>Close</button></div>
    <ul class="p20List">
      <li>Use <b>Staff</b> chat tab for moderator help</li>
      <li>Report scams via the 🚨 button</li>
      <li>Discord: header <b>Discord</b> button</li>
      <li>Suggestions: Suggestions tab (votes board)</li>
    </ul>`);
}

/* 19: Simple cosmetics — name glow local */
function applyGlow() {
  document.body.classList.toggle('nameGlow', store.get('pdx.nameGlow') === '1');
}
function toggleGlow() {
  store.set('pdx.nameGlow', store.get('pdx.nameGlow') === '1' ? '0' : '1');
  applyGlow();
  toast(store.get('pdx.nameGlow') === '1' ? 'Name glow on' : 'Name glow off');
}
applyGlow();

/* 20: Milestone celebration toast when crossing % thresholds */
let lastPct = null;
function watchMilestones() {
  document.addEventListener('pdx:dex', () => {
    const p = P(); if (!p || !p.summary) return;
    const pct = Math.floor(p.summary().pct || 0);
    if (lastPct == null) { lastPct = pct; return; }
    for (const t of [10, 25, 50, 75, 90, 100]) {
      if (lastPct < t && pct >= t) toast(`🎉 Milestone: ${t}% Pokédex complete!`);
    }
    lastPct = pct;
  });
}
watchMilestones();

/* Nav pack */
function ensureNav() {
  if ($('#pack20Nav')) return;
  const tools = document.querySelector('#viewbar .viewtools') || $('#viewbar');
  if (!tools) return;
  const wrap = document.createElement('span');
  wrap.id = 'pack20Nav';
  wrap.className = 'siteExtraNav';
  wrap.innerHTML = `
    <button type="button" class="viewbtn" id="p20Size" title="XXL/XXS/Lucky">📏</button>
    <button type="button" class="viewbtn" id="p20Trivia" title="Daily trivia">🧠</button>
    <button type="button" class="viewbtn" id="p20CosQ" title="Costume quiz">🎩</button>
    <button type="button" class="viewbtn" id="p20Mirror" title="Mirror trades">🪞</button>
    <button type="button" class="viewbtn" id="p20Rsv" title="Reserved trades">🔒</button>
    <button type="button" class="viewbtn" id="p20Travel" title="Travel wishlist">✈️</button>
    <button type="button" class="viewbtn" id="p20Recent" title="Recent species">🕘</button>
    <button type="button" class="viewbtn" id="p20Staff" title="Staff">👮</button>`;
  tools.insertBefore(wrap, tools.firstChild);
  $('#p20Size').onclick = openSizeLucky;
  $('#p20Trivia').onclick = openTrivia;
  $('#p20CosQ').onclick = () => openNameQuiz('costume');
  $('#p20Mirror').onclick = openMirrorHelper;
  $('#p20Rsv').onclick = openReserved;
  $('#p20Travel').onclick = openTravelWish;
  $('#p20Recent').onclick = openRecentSpecies;
  $('#p20Staff').onclick = openStaff;

  // UX toggles extension
  const box = $('#uxToggles');
  if (box && !$('#uxOneHand')) {
    const mk = (id, label, title, fn, on) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'uxbtn' + (on ? ' on' : ''); b.id = id;
      b.textContent = label; b.title = title; b.onclick = () => { fn(); b.classList.toggle('on'); };
      box.appendChild(b);
    };
    mk('uxOneHand', '1-hand', 'One-hand mode', toggleOneHand, store.get('pdx.oneHand') === '1');
    mk('uxBigTap', 'Big tap', 'Larger tap targets', toggleBigTap, store.get('pdx.bigTap') === '1');
    mk('uxCB', 'CB shiny', 'Colorblind shiny markers', toggleCB, store.get('pdx.cbShiny') === '1');
    mk('uxGlow', 'Glow', 'Name glow', toggleGlow, store.get('pdx.nameGlow') === '1');
    mk('uxDm', 'DM✓', 'Confirm before DM intent', toggleDmPref, store.get('pdx.dmConfirm') === '1');
    mk('uxRel', '🤝', 'Reliable trader flair', openTraderBadge, store.get('pdx.reliableTrader') === '1');
  }
}
document.addEventListener('DOMContentLoaded', ensureNav);
setTimeout(ensureNav, 700);
setTimeout(() => { ensureNav(); paintTraderFlair(); applyHidden(); injectFriendQR(); }, 2000);

const mo = new MutationObserver(() => {
  ensureNav();
  applyHidden();
  paintTraderFlair();
  injectFriendQR();
});
mo.observe(document.documentElement, { childList: true, subtree: true });
})();
