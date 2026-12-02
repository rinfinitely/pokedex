/**
 * pokedex.world — trading: trade lists, match finder, list generator (PNG export).
 * Needs social.sql. Item keys: catalog id, or "<id>:s" for the shiny version.
 */
(function () {
  const P = window.PDX;
  const { $, escapeHtml: esc, showToast } = P;
  const { card, btn, btnP, input } = P.ui;

  let lists = null;           // saved { offering, wanting, note } for the signed-in user
  let listsLoaded = false;

  async function loadLists(force) {
    if (listsLoaded && !force) return lists;
    const { data, error } = await P.sb.from('trade_lists').select('offering,wanting,note,updated_at').eq('user_id', P.user.id).maybeSingle();
    if (error) { if (P.dbMissing(error)) P.socialReady = false; throw error; }
    lists = data || { offering: [], wanting: [], note: '' };
    listsLoaded = true;
    return lists;
  }
  P.hooks.onLeave.push(() => { lists = null; listsLoaded = false; });
  P.hooks.beforeEnter.push(() => { lists = null; listsLoaded = false; return true; });

  const tabs = (tab) => `<div class="flex flex-wrap gap-1 mb-4">${[['lists', '/trading', '📋 My lists'], ['matches', '/matches', '🔁 Matches'], ['generator', '/list-generator', '🖼 List generator']]
    .map(([id, href, l]) => `<a href="${href}" data-link class="tab-btn px-3 py-1.5 rounded-lg text-xs font-medium ${tab === id ? 'active' : 'bg-slate-800/50 text-slate-400'}">${l}</a>`).join('')}</div>`;

  P.views.trading = async function (root, route, live) {
    if (!P.sb || !P.user) return P.needLogin(root, 'trade with other trainers');
    if (!P.socialReady) return P.setupNotice(root);
    try { await loadLists(); } catch (e) { return P.dbMissing(e) ? P.setupNotice(root) : (root.innerHTML = '<p class="text-red-400 text-sm">Could not load trade lists.</p>'); }
    if (!live()) return;
    root.innerHTML = tabs(route.tab) + '<div id="tBody"></div>';
    const body = root.querySelector('#tBody');
    if (route.tab === 'matches') return matchesTab(body, live);
    if (route.tab === 'generator') return generatorTab(body);
    return listsTab(body);
  };

  const tileGrid = (keys, hl) => keys.length ? `<div class="grid gap-1.5" style="grid-template-columns:repeat(auto-fill,minmax(64px,1fr))">${keys.map(k => P.itemTile(k, { highlight: hl && hl.has(k) })).join('')}</div>`
    : '<p class="text-xs text-slate-600">Nothing listed</p>';

  // =====================================================================
  // My lists
  // =====================================================================
  function listsTab(body) {
    const l = lists;
    body.innerHTML = `
      ${!P.me?.friend_code ? `<div class="mb-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-sm text-amber-200">Add your friend code in <a href="/settings" data-link class="underline">Edit profile</a> so trade partners can add you.</div>` : ''}
      <div class="flex items-center justify-between mb-3"><h1 class="text-lg font-semibold">Your trade lists</h1><button type="button" id="editLists" class="${btnP}">${l.offering.length || l.wanting.length ? 'Edit lists' : 'Create trade lists'}</button></div>
      <div class="grid lg:grid-cols-2 gap-4">
        <section class="${card} p-4"><h2 class="text-sm font-semibold mb-2">For trade <span class="text-slate-500 font-normal">(${l.offering.length})</span></h2>${tileGrid(l.offering)}</section>
        <section class="${card} p-4"><h2 class="text-sm font-semibold mb-2">Looking for <span class="text-slate-500 font-normal">(${l.wanting.length})</span></h2>${tileGrid(l.wanting)}</section>
      </div>
      ${l.note ? `<p class="mt-3 text-sm text-slate-400">Note: ${esc(l.note)}</p>` : ''}
      <p class="mt-4 text-xs text-slate-500">Your lists are public so other trainers can find matches with you. <a href="/matches" data-link class="text-indigo-300 hover:underline">See your matches →</a></p>`;
    body.querySelector('#editLists').onclick = () => openEditor(() => listsTab(body));
  }

  // Editor popup: works on a draft; nothing is saved until Save
  function openEditor(done) {
    const draft = { offering: [...lists.offering], wanting: [...lists.wanting], note: lists.note || '' };
    let which = 'offering', q = '', shiny = false;
    const m = P.modal(`<div class="flex items-center justify-between mb-3"><h2 class="font-semibold">Trade lists</h2><button type="button" class="text-slate-400 hover:text-white px-2" data-x aria-label="Close">✕</button></div>
      <div class="flex gap-1 mb-3" id="edTabs"></div>
      <div class="flex flex-wrap gap-2 mb-2"><input id="edQ" type="search" placeholder="Search Pokémon or dex number…" class="${input} flex-1 min-w-[160px]" autocomplete="off">
        <label class="flex items-center gap-2 text-sm px-3 py-2 rounded-xl bg-slate-950 border border-slate-700"><input type="checkbox" id="edShiny" class="rounded border-slate-600 bg-slate-800 text-indigo-500"> ✨ Shiny</label></div>
      <p class="text-[11px] text-slate-500 mb-1">Tap to add or remove. Showing the first 120 matches — search to narrow down.</p>
      <div id="edGrid" class="grid gap-1.5 max-h-52 overflow-y-auto mb-3 pr-1" style="grid-template-columns:repeat(auto-fill,minmax(72px,1fr))"></div>
      <h3 class="text-xs font-semibold text-slate-400 mb-1" id="edSelTitle"></h3>
      <div id="edSel" class="grid gap-1.5 max-h-40 overflow-y-auto mb-3 pr-1" style="grid-template-columns:repeat(auto-fill,minmax(64px,1fr))"></div>
      <label class="text-[11px] text-slate-500" for="edNote">Note (optional, 200 characters)</label>
      <input id="edNote" maxlength="200" class="${input} mb-3" value="${esc(draft.note)}">
      <p id="edMsg" class="text-xs text-red-400 mb-2"></p>
      <div class="flex justify-end gap-2"><button type="button" class="${btn}" data-x>Cancel</button><button type="button" id="edSave" class="${btnP}">Save</button></div>`, { wide: true });

    const byId = P.byId();
    const draw = () => {
      m.querySelector('#edTabs').innerHTML = [['offering', 'For trade'], ['wanting', 'Looking for']].map(([k, l]) =>
        `<button type="button" data-w="${k}" class="tab-btn px-3 py-1.5 rounded-lg text-xs font-medium ${which === k ? 'active' : 'bg-slate-800/50 text-slate-400'}">${l} (${draft[k].length})</button>`).join('');
      const ql = q.toLowerCase();
      // base species first, then names that start with the query, then forms/costumes
      const rank = (p) => (p.isCostume || p.isMega || p.isGmax || p.isRegional || p.isForm ? 2 : 0) + (ql && p.name.toLowerCase().startsWith(ql) ? 0 : 1);
      const res = P.allPokemon.filter(p => p.image && (!ql || p.name.toLowerCase().includes(ql) || String(p.dexNr) === ql))
        .map((p, i) => [rank(p), i, p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 120).map(x => x[2]);
      const cur = new Set(draft[which]);
      m.querySelector('#edGrid').innerHTML = res.map(p => { const k = P.itemKey(p.id, shiny); return `<button type="button" data-k="${esc(k)}" aria-pressed="${cur.has(k)}" class="rounded-xl ${cur.has(k) ? 'ring-2 ring-emerald-500' : ''}">${P.itemTile(k)}</button>`; }).join('') || '<p class="text-sm text-slate-500 col-span-full py-4 text-center">No matches</p>';
      m.querySelector('#edSelTitle').textContent = `${which === 'offering' ? 'For trade' : 'Looking for'}: ${draft[which].length} / 200`;
      m.querySelector('#edSel').innerHTML = draft[which].map(k => `<button type="button" data-k="${esc(k)}" title="Remove" class="rounded-xl hover:ring-2 hover:ring-red-500">${P.itemTile(k)}</button>`).join('') || '<p class="text-xs text-slate-600 col-span-full">Empty</p>';
    };
    draw();
    const toggle = (k) => {
      const a = draft[which], i = a.indexOf(k);
      if (i >= 0) a.splice(i, 1); else if (a.length < 200) a.push(k); else showToast('List is full (200)');
      draw();
    };
    m.addEventListener('click', (e) => {
      const w = e.target.closest('[data-w]'); if (w) { which = w.dataset.w; draw(); return; }
      const k = e.target.closest('[data-k]'); if (k) toggle(k.dataset.k);
    });
    m.querySelector('#edQ').addEventListener('input', P.debounce((e) => { q = e.target.value.trim(); draw(); }, 150));
    m.querySelector('#edShiny').addEventListener('change', (e) => { shiny = e.target.checked; draw(); });
    m.querySelectorAll('[data-x]').forEach(b => b.onclick = P.closeModal);
    m.querySelector('#edSave').onclick = async (e) => {
      const b = e.currentTarget; b.disabled = true;
      const row = { user_id: P.user.id, offering: draft.offering.filter(k => byId.has(P.parseItem(k).id)), wanting: draft.wanting.filter(k => byId.has(P.parseItem(k).id)),
        note: m.querySelector('#edNote').value.trim() || null, updated_at: new Date().toISOString() };
      const { error } = await P.sb.from('trade_lists').upsert(row);
      b.disabled = false;
      if (error) { m.querySelector('#edMsg').textContent = 'Could not save: ' + error.message; return; }
      lists = { offering: row.offering, wanting: row.wanting, note: row.note || '' };
      P.closeModal(); showToast('Trade lists saved'); done();
    };
  }

  // =====================================================================
  // Matches
  // =====================================================================
  async function matchesTab(body, live) {
    const l = lists;
    if (!l.offering.length && !l.wanting.length) {
      body.innerHTML = `<div class="${card} p-8 text-center"><p class="font-semibold">Create your trade lists first</p><p class="text-sm text-slate-400 mt-1">Matches compare what you offer and what you're looking for with other trainers.</p><a href="/trading" data-link class="${btnP} inline-block mt-4">Create lists</a></div>`;
      return;
    }
    body.innerHTML = '<p class="py-10 text-center text-slate-500 text-sm">Finding matches…</p>';
    const cols = 'user_id,offering,wanting,note,updated_at,profiles(username,display_name,avatar_url,team,friend_code,banned_until,caught_count,completion_pct)';
    const [a, b] = await Promise.all([
      l.wanting.length ? P.sb.from('trade_lists').select(cols).overlaps('offering', l.wanting).neq('user_id', P.user.id).limit(100) : { data: [] },
      l.offering.length ? P.sb.from('trade_lists').select(cols).overlaps('wanting', l.offering).neq('user_id', P.user.id).limit(100) : { data: [] },
    ]);
    if (!live()) return;
    if (a.error || b.error) { body.innerHTML = '<p class="text-red-400 text-sm">Could not load matches.</p>'; return; }
    const mineO = new Set(l.offering), mineW = new Set(l.wanting);
    const map = new Map();
    for (const r of [...(a.data || []), ...(b.data || [])]) {
      if (!r.profiles || P.isBanned(r.profiles) || map.has(r.user_id)) continue;
      const theyHave = r.offering.filter(k => mineW.has(k));
      const iHave = r.wanting.filter(k => mineO.has(k));
      if (!theyHave.length && !iHave.length) continue;
      map.set(r.user_id, { ...r, theyHave, iHave, kind: theyHave.length && iHave.length ? 'mutual' : theyHave.length ? 'they' : 'me' });
    }
    const all = [...map.values()];
    let filter = 'all', sort = 'best';
    const list = () => {
      let rows = all.filter(r => filter === 'all' || r.kind === filter);
      rows.sort(sort === 'best' ? (x, y) => (y.kind === 'mutual') - (x.kind === 'mutual') || Math.min(y.theyHave.length, y.iHave.length || 99) - Math.min(x.theyHave.length, x.iHave.length || 99) || (y.theyHave.length + y.iHave.length) - (x.theyHave.length + x.iHave.length)
        : (x, y) => (y.theyHave.length + y.iHave.length) - (x.theyHave.length + x.iHave.length));
      return rows;
    };
    const cnt = (k) => all.filter(r => r.kind === k).length;
    const draw = () => {
      const rows = list();
      body.innerHTML = `<div class="flex flex-wrap items-center gap-2 mb-4">
        ${[['all', `All (${all.length})`], ['mutual', `Two-way (${cnt('mutual')})`], ['they', `They have what I want (${cnt('they')})`], ['me', `They want what I offer (${cnt('me')})`]]
          .map(([k, t]) => `<button type="button" data-f="${k}" class="tab-btn px-3 py-1.5 rounded-lg text-xs font-medium ${filter === k ? 'active' : 'bg-slate-800/50 text-slate-400'}">${t}</button>`).join('')}
        <select id="mSort" aria-label="Sort" class="${input} !w-auto ml-auto"><option value="best" ${sort === 'best' ? 'selected' : ''}>Best match</option><option value="most" ${sort === 'most' ? 'selected' : ''}>Most Pokémon</option></select></div>
        <div class="space-y-3">${rows.map(r => { const p = r.profiles; const t = { team: p.team }; return `<article class="${card} p-4">
          <div class="flex flex-wrap items-center gap-3 mb-3">
            <a href="/u/${encodeURIComponent(p.username)}" data-link class="flex items-center gap-3 min-w-0">${P.avatar(p, 40)}<div class="min-w-0"><div class="font-semibold truncate">${esc(p.display_name || p.username)}</div><div class="text-xs text-slate-500">@${esc(p.username)} · updated ${P.ago(r.updated_at)}</div></div></a>
            <span class="px-2 py-0.5 rounded text-[10px] font-semibold ${r.kind === 'mutual' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-700 text-slate-300'}">${r.kind === 'mutual' ? 'TWO-WAY MATCH' : r.kind === 'they' ? 'HAS WHAT YOU WANT' : 'WANTS WHAT YOU OFFER'}</span>
            ${p.friend_code ? `<button type="button" data-fc="${esc(p.friend_code)}" class="${btn} ml-auto font-mono">${P.fmtCode(p.friend_code)} 📋</button>` : '<span class="ml-auto text-xs text-slate-600">No friend code</span>'}</div>
          <div class="grid md:grid-cols-2 gap-3">
            <div><h3 class="text-[11px] uppercase tracking-wider text-slate-500 mb-1">They can give you (${r.theyHave.length})</h3>${tileGrid(r.theyHave, new Set(r.theyHave))}</div>
            <div><h3 class="text-[11px] uppercase tracking-wider text-slate-500 mb-1">You can give them (${r.iHave.length})</h3>${tileGrid(r.iHave, new Set(r.iHave))}</div></div>
          ${r.note ? `<p class="mt-3 text-xs text-slate-400 break-words">“${esc(r.note)}”</p>` : ''}</article>`; }).join('')
          || `<div class="${card} p-8 text-center text-slate-400">No matches yet. As more trainers add lists, matches appear here.</div>`}</div>`;
    };
    draw();
    body.addEventListener('click', (e) => {
      const f = e.target.closest('[data-f]'); if (f) { filter = f.dataset.f; draw(); return; }
      const c = e.target.closest('[data-fc]'); if (c) navigator.clipboard?.writeText(c.dataset.fc).then(() => showToast('Friend code copied'));
    });
    body.addEventListener('change', (e) => { if (e.target.id === 'mSort') { sort = e.target.value; draw(); } });
  }

  // =====================================================================
  // List generator (canvas -> PNG)
  // =====================================================================
  const BG = {
    indigo:   ['#1e1b4b', '#4338ca'],
    night:    ['#0b0f1a', '#1e293b'],
    rose:     ['#4c0519', '#be123c'],
    forest:   ['#052e16', '#15803d'],
    sunset:   ['#7c2d12', '#f59e0b'],
  };
  const imgCache = new Map();
  function loadImg(url) {
    if (!url) return Promise.resolve(null);
    if (imgCache.has(url)) return imgCache.get(url);
    const pr = new Promise((res) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = url; });
    imgCache.set(url, pr); return pr;
  }

  function generatorTab(body) {
    const l = lists;
    if (!l.offering.length && !l.wanting.length) {
      body.innerHTML = `<div class="${card} p-8 text-center"><p class="font-semibold">Create your trade lists first</p><a href="/trading" data-link class="${btnP} inline-block mt-4">Create lists</a></div>`; return;
    }
    const opt = { show: 'both', title: `${P.me?.display_name || P.me?.username || 'My'} trade list`, theme: 'indigo', names: true, note: true };
    body.innerHTML = `<div class="grid lg:grid-cols-[280px_1fr] gap-4">
      <div class="${card} p-4 space-y-3 h-fit">
        <div><label class="text-[11px] text-slate-500" for="gShow">Include</label><select id="gShow" class="${input}"><option value="both">Both lists</option><option value="wanting">Looking for only</option><option value="offering">For trade only</option></select></div>
        <div><label class="text-[11px] text-slate-500" for="gTitle">Title</label><input id="gTitle" maxlength="40" class="${input}" value="${esc(opt.title)}"></div>
        <div><label class="text-[11px] text-slate-500" for="gTheme">Background</label><select id="gTheme" class="${input}">${Object.keys(BG).map(k => `<option value="${k}" class="capitalize">${k}</option>`).join('')}</select></div>
        <label class="flex items-center gap-2 text-sm"><input type="checkbox" id="gNames" checked class="rounded border-slate-600 bg-slate-800 text-indigo-500"> Show names</label>
        <label class="flex items-center gap-2 text-sm"><input type="checkbox" id="gNote" checked class="rounded border-slate-600 bg-slate-800 text-indigo-500"> Show note &amp; friend code</label>
        <div class="flex flex-wrap gap-2 pt-1"><button type="button" id="gDl" class="${btnP}">⬇ Download PNG</button><button type="button" id="gCopy" class="${btn}">Copy as text</button></div>
        <p id="gMsg" class="text-xs text-slate-500"></p></div>
      <div class="${card} p-3 overflow-auto"><canvas id="gCanvas" class="max-w-full h-auto rounded-xl" aria-label="List preview"></canvas></div></div>`;
    const cv = body.querySelector('#gCanvas');
    let seq = 0;
    const render = async () => {
      const my = ++seq;
      const sections = [];
      if (opt.show !== 'offering' && l.wanting.length) sections.push(['Looking for', l.wanting]);
      if (opt.show !== 'wanting' && l.offering.length) sections.push(['For trade', l.offering]);
      const W = 1000, pad = 36, cols = 7, cell = (W - pad * 2) / cols, tile = opt.names ? cell - 8 : cell - 8;
      const rowsH = (n) => Math.ceil(n / cols) * (opt.names ? cell + 14 : cell - 8);
      const noteLine = opt.note && (l.note || P.me?.friend_code);
      let H = pad + 56 + (noteLine ? 30 : 0);
      for (const [, keys] of sections) H += 44 + rowsH(Math.min(keys.length, 70)) + 16;
      H += 24;
      const imgs = await Promise.all(sections.flatMap(([, keys]) => keys.slice(0, 70)).map(k => { const { id, shiny } = P.parseItem(k); const p = P.byId().get(id); return loadImg(p ? (shiny && p.shinyImage ? p.shinyImage : p.image)?.replace(/ /g, '%20') : null); }));
      if (my !== seq) return;
      cv.width = W; cv.height = H;
      const g = cv.getContext('2d');
      const [c1, c2] = BG[opt.theme];
      const grad = g.createLinearGradient(0, 0, W, H); grad.addColorStop(0, c1); grad.addColorStop(1, c2);
      g.fillStyle = grad; g.fillRect(0, 0, W, H);
      g.fillStyle = '#fff'; g.font = '700 34px Inter, system-ui, sans-serif'; g.textBaseline = 'top';
      g.fillText(opt.title || ' ', pad, pad);
      let y = pad + 56;
      if (noteLine) {
        g.font = '500 17px Inter, system-ui, sans-serif'; g.fillStyle = 'rgba(255,255,255,.85)';
        const t = [P.me?.friend_code ? 'Friend code: ' + P.fmtCode(P.me.friend_code) : '', l.note || ''].filter(Boolean).join('   ·   ');
        g.fillText(t.slice(0, 95), pad, y - 8); y += 30 - 8;
      }
      let ii = 0;
      for (const [label, keys] of sections) {
        const shown = keys.slice(0, 70);
        g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.roundRect(pad, y, W - pad * 2, 36, 10); g.fill();
        g.fillStyle = '#fff'; g.font = '600 20px Inter, system-ui, sans-serif'; g.fillText(`${label} (${keys.length})`, pad + 14, y + 8);
        y += 44;
        shown.forEach((k, i) => {
          const cx = pad + (i % cols) * cell, cy = y + Math.floor(i / cols) * (opt.names ? cell + 14 : cell - 8);
          g.fillStyle = 'rgba(255,255,255,.1)'; g.beginPath(); g.roundRect(cx + 2, cy, cell - 4, (opt.names ? cell + 6 : cell - 12), 12); g.fill();
          const im = imgs[ii++];
          const sz = cell - 28;
          if (im) g.drawImage(im, cx + (cell - sz) / 2, cy + 4, sz, sz);
          const { id, shiny } = P.parseItem(k); const p = P.byId().get(id);
          if (shiny) { g.font = '16px sans-serif'; g.fillStyle = '#fde68a'; g.fillText('✨', cx + cell - 26, cy + 6); }
          if (opt.names && p) { g.font = '500 12px Inter, system-ui, sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(p.name.length > 18 ? p.name.slice(0, 17) + '…' : p.name, cx + cell / 2, cy + sz + 10); g.textAlign = 'left'; }
        });
        y += rowsH(shown.length) + 16;
        if (keys.length > shown.length) { g.font = '500 14px Inter, sans-serif'; g.fillStyle = 'rgba(255,255,255,.7)'; g.fillText(`+${keys.length - shown.length} more`, pad, y - 14); }
      }
      g.font = '500 13px Inter, system-ui, sans-serif'; g.fillStyle = 'rgba(255,255,255,.55)'; g.textAlign = 'right'; g.fillText('pokedex.world', W - pad, H - 26); g.textAlign = 'left';
    };
    const re = P.debounce(render, 120);
    body.querySelector('#gShow').onchange = (e) => { opt.show = e.target.value; render(); };
    body.querySelector('#gTitle').oninput = (e) => { opt.title = e.target.value; re(); };
    body.querySelector('#gTheme').onchange = (e) => { opt.theme = e.target.value; render(); };
    body.querySelector('#gNames').onchange = (e) => { opt.names = e.target.checked; render(); };
    body.querySelector('#gNote').onchange = (e) => { opt.note = e.target.checked; render(); };
    body.querySelector('#gDl').onclick = () => {
      try {
        cv.toBlob((blob) => {
          if (!blob) return showToast('Could not create image');
          const url = URL.createObjectURL(blob); const a = document.createElement('a');
          a.href = url; a.download = 'pokedex-world-trade-list.png'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        }, 'image/png');
      } catch { showToast('Image export was blocked by the browser'); }
    };
    body.querySelector('#gCopy').onclick = () => {
      const nm = (k) => { const { id, shiny } = P.parseItem(k); const p = P.byId().get(id); return (shiny ? '✨ ' : '') + (p ? p.name : id); };
      const t = [`${opt.title}`, P.me?.friend_code ? 'Friend code: ' + P.fmtCode(P.me.friend_code) : '', '',
        opt.show !== 'offering' && l.wanting.length ? 'LOOKING FOR:\n' + l.wanting.map(nm).join(', ') : '', '',
        opt.show !== 'wanting' && l.offering.length ? 'FOR TRADE:\n' + l.offering.map(nm).join(', ') : ''].filter((x, i, a) => x || (a[i - 1] && a[i + 1])).join('\n');
      navigator.clipboard?.writeText(t).then(() => showToast('Copied'));
    };
    render();
  }
})();
