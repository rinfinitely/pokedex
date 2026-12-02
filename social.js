/**
 * pokedex.world — router, profiles, trainers, community, announcements, ban screen.
 * Runs on top of app.js (window.PDX). Needs social.sql in Supabase for the online parts.
 * Clean URLs: /dex /trading /matches /list-generator /community /events /suggestions /trainers /u/<name> /admin
 */
(function () {
  const P = window.PDX;
  const { $, escapeHtml: esc, imgUrl, showToast } = P;
  const VIEWS = (P.views = {});
  const PCOLS = 'user_id,username,display_name,bio,avatar_url,banner_url,team,friend_code,slug,theme,hide_shinies,hide_completion,hide_badges,hide_leaderboard,caught_count,shiny_count,lucky_count,hundo_count,completion_pct,stats_updated_at,views,is_admin,is_mod,banned_until,created_at';
  P.PCOLS = PCOLS;
  P.me = null;
  P.socialReady = true;

  const THEMES = {
    indigo:   'from-indigo-600 to-violet-600',
    rose:     'from-rose-600 to-pink-500',
    forest:   'from-emerald-700 to-green-500',
    sunset:   'from-orange-600 to-amber-400',
    midnight: 'from-slate-800 to-slate-600',
  };
  const TEAMS = { valor: ['Valor', 'text-red-400'], mystic: ['Mystic', 'text-sky-400'], instinct: ['Instinct', 'text-yellow-300'] };
  P.THEMES = THEMES;

  // ---------- small helpers ----------
  const fmtCode = (c) => (c || '').replace(/(\d{4})(?=\d)/g, '$1 ').trim();
  P.fmtCode = fmtCode;
  const num = (n) => Number(n || 0).toLocaleString();
  function ago(iso) {
    if (!iso) return 'never';
    const s = Math.max(1, (Date.now() - new Date(iso)) / 1000);
    if (s < 90) return 'just now';
    const m = s / 60; if (m < 90) return Math.round(m) + ' min ago';
    const h = m / 60; if (h < 36) return Math.round(h) + ' h ago';
    const d = h / 24; if (d < 60) return Math.round(d) + ' d ago';
    return Math.round(d / 30) + ' mo ago';
  }
  P.ago = ago;
  const isBanned = (p) => p && p.banned_until && new Date(p.banned_until) > new Date();
  P.isBanned = isBanned;
  const safeUrl = (u) => (/^https:\/\/[^\s"'<>]+$/i.test(u || '') ? u : '');
  const likeEsc = (s) => s.replace(/[\\%_]/g, '\\$&');
  const dbMissing = (e) => e && (e.code === 'PGRST205' || e.code === '42P01' || e.code === 'PGRST202' || /does not exist|schema cache/i.test(e.message || ''));
  P.dbMissing = dbMissing;

  P.avatar = function (p, size = 40) {
    const url = safeUrl(p && p.avatar_url);
    const letter = esc(((p && (p.display_name || p.username)) || '?').charAt(0).toUpperCase());
    const st = `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px`;
    return url
      ? `<img src="${esc(url)}" alt="" referrerpolicy="no-referrer" loading="lazy" style="${st}" class="rounded-xl object-cover bg-slate-800 flex-shrink-0" onerror="this.outerHTML='<div style=&quot;${st}&quot; class=&quot;rounded-xl bg-slate-700 flex items-center justify-center font-bold flex-shrink-0&quot;>${letter}</div>'">`
      : `<div style="${st}" class="rounded-xl bg-slate-700 flex items-center justify-center font-bold flex-shrink-0">${letter}</div>`;
  };

  // Catalog lookup used for trade tiles
  let byIdCache = null;
  P.byId = function () {
    if (!byIdCache || byIdCache.size !== P.allPokemon.length) { byIdCache = new Map(P.allPokemon.map(p => [p.id, p])); }
    return byIdCache;
  };
  P.itemKey = (id, shiny) => (shiny ? id + ':s' : id);
  P.parseItem = (k) => { const s = k.endsWith(':s'); return { id: s ? k.slice(0, -2) : k, shiny: s }; };
  P.itemTile = function (key, opts = {}) {
    const { id, shiny } = P.parseItem(key);
    const p = P.byId().get(id);
    const img = p ? imgUrl(shiny && p.shinyImage ? p.shinyImage : p.image) : '';
    const name = p ? p.name : id;
    return `<div class="relative flex flex-col items-center p-1.5 rounded-xl bg-slate-900/80 border ${opts.highlight ? 'border-emerald-500/80 ring-1 ring-emerald-500/60' : 'border-slate-700/50'}" title="${esc(name)}${shiny ? ' (shiny)' : ''}">
      ${shiny ? '<span class="absolute top-0.5 right-1 text-[10px]" aria-hidden="true">✨</span>' : ''}
      <div class="w-14 h-14 flex items-center justify-center">${img ? `<img src="${img}" alt="" loading="lazy" class="sprite-hq" onerror="this.style.display='none'">` : ''}</div>
      <div class="text-[10px] text-center leading-tight truncate w-full text-slate-300">${esc(name)}</div></div>`;
  };

  // ---------- modal ----------
  let escHandler = null;
  P.closeModal = function () {
    const m = $('modalRoot'); if (m) m.innerHTML = '';
    if (escHandler) { document.removeEventListener('keydown', escHandler); escHandler = null; }
    if (P._onModalClose) { const f = P._onModalClose; P._onModalClose = null; f(); }
  };
  P.modal = function (html, { wide = false, onClose } = {}) {
    P.closeModal();
    const w = document.createElement('div');
    w.className = 'fixed inset-0 z-[105] flex items-center justify-center p-4 bg-black/60';
    w.innerHTML = `<div role="dialog" aria-modal="true" class="w-full ${wide ? 'max-w-3xl' : 'max-w-md'} max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">${html}</div>`;
    w.addEventListener('mousedown', (e) => { if (e.target === w) P.closeModal(); });
    $('modalRoot').appendChild(w);
    P._onModalClose = onClose || null;
    escHandler = (e) => { if (e.key === 'Escape') P.closeModal(); };
    document.addEventListener('keydown', escHandler);
    const first = w.querySelector('input,textarea,select,button'); if (first) first.focus();
    return w.firstElementChild;
  };

  const card = 'rounded-2xl bg-slate-800/70 border border-slate-700/50';
  const btn = 'px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 transition';
  const btnP = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 transition disabled:opacity-60';
  const input = 'w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-indigo-500';
  P.ui = { card, btn, btnP, input };

  P.needLogin = function (root, what) {
    root.innerHTML = `<div class="${card} p-8 text-center"><p class="text-lg font-semibold">Log in to ${esc(what)}</p>
      <p class="text-sm text-slate-400 mt-1">${P.supabaseConfigured ? 'Create a free account to use this.' : 'Accounts are not set up on this site yet.'}</p>
      ${P.supabaseConfigured ? `<button type="button" id="needLoginBtn" class="${btnP} mt-4">Log in / Create account</button>` : ''}</div>`;
    const b = root.querySelector('#needLoginBtn'); if (b) b.onclick = () => P.openLogin();
  };
  P.setupNotice = function (root, file = 'social.sql') {
    root.innerHTML = `<div class="${card} p-8 text-center"><p class="text-lg font-semibold">One more setup step</p>
      <p class="text-sm text-slate-400 mt-1">Run <code class="px-1.5 py-0.5 rounded bg-slate-900">${file}</code> in the Supabase SQL Editor, then reload this page.</p></div>`;
  };

  // =====================================================================
  // Router
  // =====================================================================
  const NAV = [
    { id: 'dex', label: '📖 Pokédex', path: '/dex' },
    { id: 'trading', label: '🔁 Trading', path: '/trading' },
    { id: 'community', label: '🏆 Community', path: '/community' },
    { id: 'trainers', label: '🌐 Trainers', path: '/trainers' },
    { id: 'admin', label: '🛡 Admin', path: '/admin', staff: true },
  ];
  const TITLES = { dex: 'Pokédex', trading: 'Trading', community: 'Community', trainers: 'Trainers', settings: 'Edit profile', profile: 'Trainer', admin: 'Admin' };

  function parse(path) {
    const p = path.replace(/\/+$/, '') || '/';
    let m;
    if (p === '/' || p === '/dex' || p === '/pokedex') return { view: 'dex' };
    if (p === '/trading' || p === '/dashboard') return { view: 'trading', tab: 'lists' };
    if (p === '/matches') return { view: 'trading', tab: 'matches' };
    if (p === '/list-generator' || p === '/list') return { view: 'trading', tab: 'generator' };
    if (p === '/community' || p === '/leaderboard') return { view: 'community', tab: 'leaderboard' };
    if (p === '/events') return { view: 'community', tab: 'events' };
    if (p === '/suggestions') return { view: 'community', tab: 'suggestions' };
    if (p === '/trainers' || p === '/social') return { view: 'trainers' };
    if (p === '/settings' || p === '/profile/edit') return { view: 'settings' };
    if (p === '/admin') return { view: 'admin' };
    if ((m = p.match(/^\/u\/([^/]+)$/))) return { view: 'profile', name: decodeURIComponent(m[1]) };
    return { view: 'dex', unknown: true };
  }
  let route = { view: 'dex' };
  let token = 0;
  let routerOn = false;

  function buildNav() {
    const nav = $('viewNav');
    nav.innerHTML = NAV.filter(n => !n.staff || P.isStaff).map(n => {
      const active = route.view === n.id || (n.id === 'trainers' && ['profile', 'settings'].includes(route.view));
      return `<a href="${n.path}" data-link class="tab-btn flex-shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium ${active ? 'active' : 'bg-slate-800/50 text-slate-400'}" ${active ? 'aria-current="page"' : ''}>${n.label}</a>`;
    }).join('');
  }

  async function render() {
    if (!routerOn) return;
    const my = ++token;
    route = parse(location.pathname);
    const dex = route.view === 'dex';
    $('dexFilters').classList.toggle('hidden', !dex);
    $('dexTabsWrap').classList.toggle('hidden', !dex);
    $('grid').classList.toggle('hidden', !dex);
    $('status').style.display = dex ? '' : 'none';
    $('viewRoot').classList.toggle('hidden', dex);
    buildNav();
    document.title = (dex ? 'pokedex.world — Pokémon GO Tracker' : `${TITLES[route.view] || ''} · pokedex.world`);
    if (dex) return;
    const root = $('viewRoot');
    root.innerHTML = '<div class="py-16 text-center text-slate-500 text-sm">Loading…</div>';
    const v = VIEWS[route.view];
    if (!v) { root.innerHTML = '<p class="py-16 text-center text-slate-500">Page not found</p>'; return; }
    try {
      if (!P.dataLoaded) await P.dataReady();
      if (my !== token) return;
      await v(root, route, () => my === token);
    } catch (e) {
      console.error(e);
      if (my === token) root.innerHTML = `<p class="py-16 text-center text-red-400 text-sm">Something went wrong. ${esc(e.message || '')}</p>`;
    }
    if (my === token) window.scrollTo({ top: 0 });
  }
  P.rerender = render;

  P.navigate = function (path, replace) {
    if (path === location.pathname + location.search) { render(); return; }
    history[replace ? 'replaceState' : 'pushState']({}, '', path);
    render();
  };
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-link]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
    e.preventDefault();
    $('chatPanel').classList.remove('open');
    P.navigate(a.getAttribute('href'));
  });
  window.addEventListener('popstate', render);

  // =====================================================================
  // Hooks into app.js: load profile, ban check, announcements, stats
  // =====================================================================
  P.hooks.beforeEnter.push(async (user) => {
    P.me = null; P.isStaff = false; P.socialReady = true;
    $('banScreen').classList.add('hidden');
    if (!user || !P.sb) return true;
    let { data, error } = await P.sb.from('profiles').select(PCOLS).eq('user_id', user.id).maybeSingle();
    if (dbMissing(error)) { P.socialReady = false; return true; }
    if (!data && !error) {
      await P.sb.rpc('ensure_my_profile');
      ({ data } = await P.sb.from('profiles').select(PCOLS).eq('user_id', user.id).maybeSingle());
    }
    P.me = data || null;
    P.isStaff = !!(data && (data.is_admin || data.is_mod));
    if (isBanned(data)) { await showBanScreen(data); return false; }
    return true;
  });

  P.hooks.afterEnter.push(async (user) => {
    routerOn = true;
    await render();
    loadAnnouncements();
    pushStats(true);
  });
  P.hooks.onLeave.push(() => {
    routerOn = false; P.me = null; P.isStaff = false;
    $('announceBar').classList.add('hidden');
    $('viewRoot').innerHTML = '';
  });

  // Guests (no hook run for chat) still get the router
  async function showBanScreen(me) {
    const box = $('banScreen');
    let info = null;
    try { const r = await P.sb.rpc('my_ban_info'); info = r.data && r.data[0]; } catch {}
    const until = new Date(me.banned_until);
    const perm = until.getFullYear() >= 9000;
    box.innerHTML = `<div class="w-full max-w-md ${card} p-6">
      <h1 class="text-xl font-bold text-red-300">Your account is suspended</h1>
      <p class="text-sm text-slate-300 mt-2">${perm ? 'This suspension is permanent.' : 'Suspended until ' + esc(until.toLocaleString()) + '.'}</p>
      ${info && info.reason ? `<p class="text-sm text-slate-400 mt-2">Reason: ${esc(info.reason.replace(/^[^—]*—\s*/, ''))}</p>` : ''}
      <form id="appealForm" class="mt-4 space-y-2"><label class="text-xs text-slate-500" for="appealText">Think this is a mistake? Send an appeal to the moderators.</label>
        <textarea id="appealText" class="${input}" rows="3" maxlength="500" minlength="5" required></textarea>
        <div class="flex gap-2"><button class="${btnP}" type="submit">Submit appeal</button><button class="${btn}" type="button" id="banOut">Log out</button></div>
        <p id="appealMsg" class="text-xs text-slate-400"></p></form></div>`;
    box.classList.remove('hidden');
    box.querySelector('#banOut').onclick = async () => { box.classList.add('hidden'); await P.sb.auth.signOut(); };
    box.querySelector('#appealForm').onsubmit = async (e) => {
      e.preventDefault();
      const { error } = await P.sb.from('ban_appeals').insert({ text: box.querySelector('#appealText').value.trim() });
      box.querySelector('#appealMsg').textContent = error ? (error.code === '23505' ? 'You already have an open appeal.' : 'Could not send appeal.') : 'Appeal sent. A moderator will review it.';
    };
  }

  async function loadAnnouncements() {
    const bar = $('announceBar');
    bar.classList.add('hidden');
    if (!P.sb) return;
    const now = new Date().toISOString();
    const { data, error } = await P.sb.from('announcements').select('id,text,starts_at,ends_at').lte('starts_at', now)
      .or(`ends_at.is.null,ends_at.gte.${now}`).order('id', { ascending: false }).limit(5);
    if (error || !data) return;
    let dismissed = []; try { dismissed = JSON.parse(P.lsGet('pdx-dismissed-ann') || '[]'); } catch {}
    const a = data.find(x => !dismissed.includes(x.id));
    if (!a) return;
    bar.innerHTML = `<div class="flex items-center gap-3 px-3 py-2 text-sm bg-indigo-950/70 border-b border-indigo-800/60 text-indigo-100"><span aria-hidden="true">📣</span><span class="flex-1">${esc(a.text)}</span>
      <button type="button" class="text-indigo-300 hover:text-white px-2" aria-label="Dismiss announcement" id="annX">×</button></div>`;
    bar.classList.remove('hidden');
    $('annX').onclick = () => { dismissed.push(a.id); P.lsSet('pdx-dismissed-ann', JSON.stringify(dismissed.slice(-30))); bar.classList.add('hidden'); };
  }

  // Public stats: counts shown on your profile and the leaderboard
  function computeStats() {
    const pr = P.progress; let caught = 0, shiny = 0, lucky = 0, hundo = 0;
    for (const p of P.allPokemon) {
      const f = pr[p.id]; if (!f) continue;
      if (f.caught) caught++; if (f.shiny) shiny++; if (f.lucky) lucky++; if (f.perfect) hundo++;
    }
    const total = P.allPokemon.length || 1;
    return { caught_count: caught, shiny_count: shiny, lucky_count: lucky, hundo_count: hundo, completion_pct: Math.min(100, Math.round(caught / total * 100)) };
  }
  let statsBusy = false;
  async function pushStats(initial) {
    if (!P.sb || !P.user || !P.me || statsBusy || !P.dataLoaded) { if (initial && P.me) { await P.dataReady(); return pushStats(false); } return; }
    const s = computeStats();
    const same = Object.keys(s).every(k => s[k] === P.me[k]);
    if (same) return;
    statsBusy = true;
    const { error } = await P.sb.from('profiles').update({ ...s, stats_updated_at: new Date().toISOString() }).eq('user_id', P.user.id);
    statsBusy = false;
    if (!error) Object.assign(P.me, s);
  }
  document.addEventListener('pdx:progress', P.debounce(() => pushStats(false), 6000));

  // =====================================================================
  // Chat: report + staff delete
  // =====================================================================
  $('chatMessages').addEventListener('click', async (e) => {
    const rep = e.target.closest('[data-chat-report]');
    const del = e.target.closest('[data-chat-del]');
    if (!rep && !del) return;
    if (del) {
      if (!confirm('Delete this message for everyone?')) return;
      const id = Number(del.dataset.chatDel);
      const { error } = await P.sb.from('chat_messages').delete().eq('id', id);
      if (error) showToast('Could not delete'); return;
    }
    openReport({ messageId: Number(rep.dataset.chatReport) });
  });

  function openReport({ messageId, userId, label }) {
    if (!P.user) { P.openLogin(); return; }
    const m = P.modal(`<h2 class="font-semibold mb-1">Report ${esc(label || 'message')}</h2>
      <p class="text-xs text-slate-500 mb-3">Moderators will review this. False reports can get you muted.</p>
      <form id="repForm" class="space-y-3"><textarea id="repText" class="${input}" rows="3" maxlength="300" minlength="3" required placeholder="What's wrong?"></textarea>
      <div class="flex gap-2 justify-end"><button type="button" class="${btn}" data-x>Cancel</button><button class="${btnP}" type="submit">Send report</button></div></form>`);
    m.querySelector('[data-x]').onclick = P.closeModal;
    m.querySelector('#repForm').onsubmit = async (e) => {
      e.preventDefault();
      const row = { reason: m.querySelector('#repText').value.trim() };
      if (messageId) {
        const msg = P.chatMsg(messageId) || null;
        row.message_id = messageId;
        row.message_text = msg ? msg.text.slice(0, 300) : null;
        row.target_user = msg ? msg.user_id : null;
      }
      if (userId) row.target_user = userId;
      const { error } = await P.sb.from('content_reports').insert(row);
      P.closeModal(); showToast(error ? 'Could not send report' : 'Report sent — thank you');
    };
  }
  P.openReport = openReport;

  // =====================================================================
  // Profile page
  // =====================================================================
  async function fetchProfile(name) {
    const lc = name.toLowerCase();
    let r = await P.sb.from('profiles').select(PCOLS).eq('slug', lc).maybeSingle();
    if (r.error) throw r.error;
    if (r.data) return r.data;
    r = await P.sb.from('profiles').select(PCOLS).ilike('username', likeEsc(name)).limit(1);
    if (r.error) throw r.error;
    return (r.data && r.data[0]) || null;
  }

  VIEWS.profile = async function (root, route, live) {
    if (!P.sb) return P.needLogin(root, 'see profiles');
    const p = await fetchProfile(route.name);
    if (!live()) return;
    if (!p) { root.innerHTML = `<div class="${card} p-10 text-center"><p class="text-lg font-semibold">No trainer called “${esc(route.name)}”</p></div>`; return; }
    const mine = P.user && P.user.id === p.user_id;
    const q = (t) => P.sb.from(t).select('*', { count: 'exact', head: true });
    const [fers, fing, isF, badges, trade] = await Promise.all([
      q('follows').eq('followee_id', p.user_id), q('follows').eq('follower_id', p.user_id),
      P.user && !mine ? P.sb.from('follows').select('followee_id').eq('follower_id', P.user.id).eq('followee_id', p.user_id).maybeSingle() : Promise.resolve({ data: null }),
      p.hide_badges ? Promise.resolve({ data: [] }) : P.sb.from('user_badges').select('badge_id,badges(name,emoji,description)').eq('user_id', p.user_id),
      P.sb.from('trade_lists').select('offering,wanting,note,updated_at').eq('user_id', p.user_id).maybeSingle(),
    ]);
    if (!live()) return;
    if (!mine) P.sb.rpc('bump_profile_views', { p_user: p.user_id }).then(() => {}, () => {});
    let following = !!isF.data;
    let followers = fers.count || 0;
    const grad = THEMES[p.theme] || THEMES.indigo;
    const banner = safeUrl(p.banner_url);
    const team = TEAMS[p.team];
    const tile = (label, val) => `<div class="rounded-xl bg-slate-900/70 border border-slate-700/50 p-3 text-center"><div class="text-lg font-bold">${val}</div><div class="text-[10px] uppercase tracking-wider text-slate-500">${label}</div></div>`;
    const tl = trade.data;
    root.innerHTML = `
      <div class="${card} overflow-hidden">
        <div class="h-32 sm:h-40 bg-gradient-to-r ${grad}" ${banner ? `style="background:url('${esc(banner)}') center/cover"` : ''}></div>
        <div class="px-4 sm:px-6 pb-5">
          <div class="flex flex-wrap items-end gap-4 -mt-10">
            <div class="rounded-2xl ring-4 ring-slate-800">${P.avatar(p, 80)}</div>
            <div class="flex-1 min-w-0 pt-10">
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="text-xl font-bold truncate">${esc(p.display_name || p.username)}</h1>
                ${p.is_admin ? '<span class="px-1.5 py-0.5 rounded bg-red-500/20 text-red-300 text-[10px] font-semibold">ADMIN</span>' : p.is_mod ? '<span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-semibold">MOD</span>' : ''}
                ${isBanned(p) ? '<span class="px-1.5 py-0.5 rounded bg-red-900/60 text-red-200 text-[10px] font-semibold">SUSPENDED</span>' : ''}
              </div>
              <div class="text-xs text-slate-400">@${esc(p.username)}${team ? ` · <span class="${team[1]}">Team ${team[0]}</span>` : ''} · joined ${new Date(p.created_at).toLocaleDateString()}</div>
            </div>
            <div class="flex gap-2 pt-10" id="profActions"></div>
          </div>
          ${p.bio ? `<p class="mt-4 text-sm text-slate-200 whitespace-pre-wrap break-words">${esc(p.bio)}</p>` : ''}
          <div class="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-400">
            <span><b class="text-slate-200" id="folN">${num(followers)}</b> followers</span><span><b class="text-slate-200">${num(fing.count)}</b> following</span><span><b class="text-slate-200">${num(p.views)}</b> profile views</span>
            ${p.friend_code ? `<button type="button" id="copyFc" class="hover:text-white">Friend code <b class="text-slate-200 font-mono">${fmtCode(p.friend_code)}</b> 📋</button>` : ''}
          </div>
          <div class="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
            ${tile('Registered', num(p.caught_count))}
            ${tile('Completion', p.hide_completion ? '—' : p.completion_pct + '%')}
            ${tile('Shinies', p.hide_shinies ? '—' : num(p.shiny_count))}
            ${tile('Hundos', num(p.hundo_count))}
          </div>
          ${p.hide_completion ? '' : `<div class="mt-3 h-1.5 bg-slate-900 rounded-full overflow-hidden"><div class="h-full bg-gradient-to-r from-indigo-500 to-violet-400" style="width:${p.completion_pct}%"></div></div>`}
          <p class="mt-1 text-[10px] text-slate-600">Stats updated ${ago(p.stats_updated_at)}</p>
        </div>
      </div>
      ${(badges.data || []).length ? `<section class="mt-4 ${card} p-4"><h2 class="text-sm font-semibold mb-2">Badges</h2><div class="flex flex-wrap gap-2">
        ${badges.data.map(b => `<span class="px-2.5 py-1 rounded-lg bg-slate-900/80 border border-slate-700/50 text-xs" title="${esc(b.badges?.description || '')}">${esc(b.badges?.emoji || '🏅')} ${esc(b.badges?.name || b.badge_id)}</span>`).join('')}</div></section>` : ''}
      ${tl && (tl.offering.length || tl.wanting.length) ? `<section class="mt-4 ${card} p-4"><div class="flex items-center justify-between mb-2"><h2 class="text-sm font-semibold">Trade lists</h2>
        ${P.user && !mine ? `<a href="/matches" data-link class="text-xs text-indigo-300 hover:underline">See my matches →</a>` : ''}</div>
        ${tl.note ? `<p class="text-xs text-slate-400 mb-3 break-words">${esc(tl.note)}</p>` : ''}
        <h3 class="text-[11px] uppercase tracking-wider text-slate-500 mb-1">For trade (${tl.offering.length})</h3>
        <div class="flex flex-wrap gap-1.5 mb-3">${tl.offering.slice(0, 40).map(k => `<div class="w-16">${P.itemTile(k)}</div>`).join('') || '<span class="text-xs text-slate-600">Nothing listed</span>'}</div>
        <h3 class="text-[11px] uppercase tracking-wider text-slate-500 mb-1">Looking for (${tl.wanting.length})</h3>
        <div class="flex flex-wrap gap-1.5">${tl.wanting.slice(0, 40).map(k => `<div class="w-16">${P.itemTile(k)}</div>`).join('') || '<span class="text-xs text-slate-600">Nothing listed</span>'}</div></section>` : ''}`;

    const acts = root.querySelector('#profActions');
    if (mine) {
      acts.innerHTML = `<a href="/settings" data-link class="${btn}">Edit profile</a>`;
    } else if (P.user) {
      acts.innerHTML = `<button type="button" id="folBtn" class="${following ? btn : btnP}">${following ? 'Following ✓' : 'Follow'}</button>
        <button type="button" id="repBtn" class="${btn}" title="Report">⚑</button>
        ${P.isStaff && P.banDialog ? `<button type="button" id="banBtn" class="${btn} text-red-300">${isBanned(p) ? 'Unban' : 'Ban…'}</button>` : ''}`;
      root.querySelector('#folBtn').onclick = async (e) => {
        const b = e.currentTarget; b.disabled = true;
        const r = following ? await P.sb.from('follows').delete().eq('follower_id', P.user.id).eq('followee_id', p.user_id)
                            : await P.sb.from('follows').insert({ follower_id: P.user.id, followee_id: p.user_id });
        b.disabled = false;
        if (r.error) return showToast('Could not update follow');
        following = !following; followers += following ? 1 : -1;
        b.className = following ? btn : btnP; b.textContent = following ? 'Following ✓' : 'Follow';
        root.querySelector('#folN').textContent = num(followers);
      };
      root.querySelector('#repBtn').onclick = () => openReport({ userId: p.user_id, label: '@' + p.username });
      const bb = root.querySelector('#banBtn');
      if (bb) bb.onclick = () => P.banDialog(p, () => P.rerender());
    } else {
      acts.innerHTML = `<button type="button" class="${btnP}" id="logToFollow">Log in to follow</button>`;
      root.querySelector('#logToFollow').onclick = () => P.openLogin();
    }
    const fc = root.querySelector('#copyFc');
    if (fc) fc.onclick = () => { navigator.clipboard?.writeText(p.friend_code).then(() => showToast('Friend code copied')); };
  };

  // =====================================================================
  // Trainers: search + following feed
  // =====================================================================
  function trainerRow(p, extra = '') {
    return `<a href="/u/${encodeURIComponent(p.username)}" data-link class="flex items-center gap-3 p-3 rounded-xl bg-slate-900/60 border border-slate-700/40 hover:border-slate-500 transition">
      ${P.avatar(p, 44)}<div class="min-w-0 flex-1"><div class="font-medium truncate">${esc(p.display_name || p.username)} <span class="text-xs text-slate-500">@${esc(p.username)}</span></div>
      <div class="text-xs text-slate-400">${extra || `${num(p.caught_count)} registered${p.hide_completion ? '' : ' · ' + p.completion_pct + '%'}${p.hide_shinies ? '' : ' · ✨ ' + num(p.shiny_count)}`}</div></div></a>`;
  }

  VIEWS.trainers = async function (root, route, live) {
    if (!P.sb) return P.needLogin(root, 'find trainers');
    root.innerHTML = `<div class="flex flex-wrap items-center gap-2 mb-4">
        <div class="relative flex-1 min-w-[200px]"><span class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm" aria-hidden="true">⌕</span>
        <input id="trSearch" type="search" aria-label="Find trainers" placeholder="Find trainers by username…" autocomplete="off" class="${input} pl-9"></div>
        ${P.user ? `<a href="/u/${encodeURIComponent(P.me?.username || '')}" data-link class="${btn}">My profile</a><a href="/settings" data-link class="${btn}">Edit profile</a>` : `<button type="button" id="trLogin" class="${btnP}">Log in</button>`}</div>
      <div id="trResults" class="space-y-2 mb-6"></div>
      <section id="feedBox" class="${card} p-4"><h2 class="text-sm font-semibold mb-2">Following feed</h2><div id="feed" class="space-y-2 text-sm text-slate-500">Loading…</div></section>`;
    const lg = root.querySelector('#trLogin'); if (lg) lg.onclick = () => P.openLogin();
    const res = root.querySelector('#trResults');
    const cacheQ = new Map(); let seq = 0;
    const search = async (qs) => {
      const my = ++seq;
      if (!qs) { res.innerHTML = ''; return; }
      let rows = cacheQ.get(qs);
      if (!rows) {
        const { data, error } = await P.sb.from('profiles').select(PCOLS).ilike('username', likeEsc(qs) + '%').order('caught_count', { ascending: false }).limit(30);
        if (error) { res.innerHTML = '<p class="text-sm text-red-400">Search failed.</p>'; return; }
        rows = data; cacheQ.set(qs, rows);
      }
      if (my !== seq) return;
      res.innerHTML = rows.length ? rows.map(p => trainerRow(p)).join('') : `<p class="text-sm text-slate-500">No trainers found for “${esc(qs)}”.</p>`;
    };
    root.querySelector('#trSearch').addEventListener('input', P.debounce((e) => search(e.target.value.trim()), 220));

    const feed = root.querySelector('#feed');
    if (!P.user) { feed.innerHTML = 'Log in and follow trainers to see their progress here.'; return; }
    const f = await P.sb.from('follows').select('followee_id').eq('follower_id', P.user.id).limit(200);
    if (!live()) return;
    const ids = (f.data || []).map(x => x.followee_id);
    if (!ids.length) { feed.innerHTML = 'You are not following anyone yet. Search for a trainer above and press Follow.'; return; }
    const { data } = await P.sb.from('profiles').select(PCOLS).in('user_id', ids).not('stats_updated_at', 'is', null).order('stats_updated_at', { ascending: false }).limit(20);
    if (!live()) return;
    feed.innerHTML = (data || []).map(p => trainerRow(p, `${num(p.caught_count)} registered${p.hide_shinies ? '' : ' · ✨ ' + num(p.shiny_count)} · updated ${ago(p.stats_updated_at)}`)).join('') || 'No recent updates.';
  };

  // =====================================================================
  // Edit profile
  // =====================================================================
  VIEWS.settings = async function (root) {
    if (!P.user) return P.needLogin(root, 'edit your profile');
    if (!P.socialReady || !P.me) return P.setupNotice(root);
    const me = P.me;
    const chk = (id, label, v) => `<label class="flex items-center gap-2 text-sm"><input type="checkbox" id="${id}" ${v ? 'checked' : ''} class="rounded border-slate-600 bg-slate-800 text-indigo-500"> ${label}</label>`;
    root.innerHTML = `<form id="setForm" class="${card} p-5 space-y-4 max-w-2xl">
      <h1 class="text-lg font-semibold">Edit profile</h1>
      <div class="grid sm:grid-cols-2 gap-3">
        <div><label class="text-[11px] text-slate-500" for="sDisp">Display name</label><input id="sDisp" maxlength="40" class="${input}" value="${esc(me.display_name || '')}"></div>
        <div><label class="text-[11px] text-slate-500" for="sTeam">Team</label><select id="sTeam" class="${input}"><option value="">—</option>${Object.entries(TEAMS).map(([k, v]) => `<option value="${k}" ${me.team === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></div>
        <div><label class="text-[11px] text-slate-500" for="sFc">Friend code (12 digits)</label><input id="sFc" inputmode="numeric" class="${input} font-mono" value="${esc(fmtCode(me.friend_code))}" placeholder="0000 0000 0000"></div>
        <div><label class="text-[11px] text-slate-500" for="sSlug">Custom profile URL</label><div class="flex items-center gap-1 text-xs text-slate-500">/u/<input id="sSlug" maxlength="30" class="${input}" value="${esc(me.slug || '')}" placeholder="${esc(me.username.toLowerCase())}"></div></div>
      </div>
      <div><label class="text-[11px] text-slate-500" for="sBio">Bio</label><textarea id="sBio" rows="3" maxlength="300" class="${input}">${esc(me.bio || '')}</textarea></div>
      <div class="grid sm:grid-cols-2 gap-3">
        <div><label class="text-[11px] text-slate-500" for="sAv">Avatar image URL (https)</label><input id="sAv" class="${input}" value="${esc(me.avatar_url || '')}"></div>
        <div><label class="text-[11px] text-slate-500" for="sBn">Banner image URL (https)</label><input id="sBn" class="${input}" value="${esc(me.banner_url || '')}"></div>
      </div>
      <div><span class="text-[11px] text-slate-500">Profile theme</span><div class="flex flex-wrap gap-2 mt-1">${Object.keys(THEMES).map(t => `<label class="cursor-pointer"><input type="radio" name="sTheme" value="${t}" ${me.theme === t ? 'checked' : ''} class="sr-only peer"><span class="block w-20 h-8 rounded-lg bg-gradient-to-r ${THEMES[t]} text-[10px] flex items-center justify-center peer-checked:ring-2 peer-checked:ring-white capitalize">${t}</span></label>`).join('')}</div></div>
      <div class="space-y-2"><span class="text-[11px] text-slate-500">Privacy</span>
        ${chk('sHs', 'Hide my shiny count', me.hide_shinies)}${chk('sHc', 'Hide my completion %', me.hide_completion)}${chk('sHb', 'Hide my badges', me.hide_badges)}${chk('sHl', 'Hide me from the leaderboard', me.hide_leaderboard)}</div>
      <p id="setMsg" class="text-xs"></p>
      <div class="flex gap-2"><button class="${btnP}" type="submit">Save</button><a href="/u/${encodeURIComponent(me.username)}" data-link class="${btn}">View profile</a></div></form>`;
    const msg = root.querySelector('#setMsg');
    root.querySelector('#setForm').onsubmit = async (e) => {
      e.preventDefault();
      const v = (id) => root.querySelector('#' + id).value.trim();
      const fc = v('sFc').replace(/\s+/g, '');
      const slug = v('sSlug').toLowerCase();
      const av = v('sAv'), bn = v('sBn');
      const fail = (t) => { msg.className = 'text-xs text-red-400'; msg.textContent = t; };
      if (fc && !/^\d{12}$/.test(fc)) return fail('Friend code must be 12 digits.');
      if (slug && !/^[a-z0-9_-]{3,30}$/.test(slug)) return fail('Custom URL: 3–30 letters, numbers, - or _.');
      if ((av && !safeUrl(av)) || (bn && !safeUrl(bn))) return fail('Image links must start with https://');
      const row = {
        display_name: v('sDisp') || null, team: v('sTeam') || null, friend_code: fc || null, slug: slug || null,
        bio: v('sBio') || null, avatar_url: av || null, banner_url: bn || null,
        theme: (root.querySelector('input[name=sTheme]:checked') || {}).value || 'indigo',
        hide_shinies: root.querySelector('#sHs').checked, hide_completion: root.querySelector('#sHc').checked,
        hide_badges: root.querySelector('#sHb').checked, hide_leaderboard: root.querySelector('#sHl').checked,
      };
      const { error } = await P.sb.from('profiles').update(row).eq('user_id', P.user.id);
      if (error) return fail(error.code === '23505' ? 'That custom URL is already taken.' : 'Could not save: ' + error.message);
      Object.assign(P.me, row);
      msg.className = 'text-xs text-emerald-400'; msg.textContent = 'Saved ✓';
    };
  };

  // =====================================================================
  // Community: leaderboard / events / suggestions
  // =====================================================================
  const csub = (tab) => `<div class="flex gap-1 mb-4">${[['leaderboard', '/community', '🏆 Leaderboard'], ['events', '/events', '⏰ Events'], ['suggestions', '/suggestions', '💡 Suggestions']]
    .map(([id, href, l]) => `<a href="${href}" data-link class="tab-btn px-3 py-1.5 rounded-lg text-xs font-medium ${tab === id ? 'active' : 'bg-slate-800/50 text-slate-400'}">${l}</a>`).join('')}</div>`;

  VIEWS.community = async function (root, route, live) {
    if (!P.sb) return P.needLogin(root, 'see the community');
    root.innerHTML = csub(route.tab) + '<div id="cBody"></div>';
    const body = root.querySelector('#cBody');
    if (route.tab === 'events') return eventsTab(body, live);
    if (route.tab === 'suggestions') return suggestionsTab(body, live);
    return leaderboardTab(body, live);
  };

  async function leaderboardTab(body, live) {
    let period = 'all', sort = 'completion_pct';
    body.innerHTML = `<div class="flex flex-wrap gap-2 mb-3 items-center">
      <select id="lbPeriod" aria-label="Period" class="${input} !w-auto"><option value="all">All time</option><option value="month">Updated this month</option><option value="90">Updated last 90 days</option></select>
      <select id="lbSort" aria-label="Sort by" class="${input} !w-auto"><option value="completion_pct">Completion %</option><option value="caught_count">Registered</option><option value="shiny_count">Shinies</option><option value="hundo_count">Hundos</option></select></div>
      <div id="lbList" class="space-y-2"></div>`;
    const list = body.querySelector('#lbList');
    const load = async () => {
      list.innerHTML = '<p class="text-sm text-slate-500">Loading…</p>';
      let q = P.sb.from('profiles').select(PCOLS).eq('hide_leaderboard', false).gt('caught_count', 0);
      if (period === 'month') { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); q = q.gte('stats_updated_at', d.toISOString()); }
      if (period === '90') q = q.gte('stats_updated_at', new Date(Date.now() - 90 * 864e5).toISOString());
      const { data, error } = await q.order(sort, { ascending: false }).order('caught_count', { ascending: false }).limit(50);
      if (!live()) return;
      if (error) return dbMissing(error) ? P.setupNotice(body) : (list.innerHTML = '<p class="text-sm text-red-400">Could not load the leaderboard.</p>');
      list.innerHTML = (data || []).map((p, i) => {
        const val = { completion_pct: p.hide_completion ? '—' : p.completion_pct + '%', caught_count: num(p.caught_count), shiny_count: p.hide_shinies ? '—' : num(p.shiny_count), hundo_count: num(p.hundo_count) }[sort];
        return `<a href="/u/${encodeURIComponent(p.username)}" data-link class="flex items-center gap-3 p-3 rounded-xl ${card} hover:border-slate-500 transition">
          <span class="w-7 text-center font-bold ${i < 3 ? 'text-lg' : 'text-slate-500 text-sm'}">${['🥇', '🥈', '🥉'][i] || i + 1}</span>${P.avatar(p, 36)}
          <span class="flex-1 min-w-0 truncate font-medium">${esc(p.display_name || p.username)} <span class="text-xs text-slate-500">@${esc(p.username)}</span></span>
          <span class="font-semibold">${val}</span></a>`;
      }).join('') || '<p class="text-sm text-slate-500">Nobody here yet — your stats appear after you register a Pokémon.</p>';
    };
    body.querySelector('#lbPeriod').onchange = (e) => { period = e.target.value; load(); };
    body.querySelector('#lbSort').onchange = (e) => { sort = e.target.value; load(); };
    load();
  }

  const icsDate = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const icsText = (t) => String(t || '').replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
  function downloadIcs(events, name) {
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//pokedex.world//EN'];
    for (const e of events) {
      const end = e.ends_at || new Date(new Date(e.starts_at).getTime() + 36e5).toISOString();
      lines.push('BEGIN:VEVENT', `UID:pdx-event-${e.id}@pokedex.world`, `DTSTAMP:${icsDate(Date.now())}`, `DTSTART:${icsDate(e.starts_at)}`, `DTEND:${icsDate(end)}`,
        `SUMMARY:${icsText(e.title)}`, `DESCRIPTION:${icsText((e.description || '') + (e.url ? '\n' + e.url : ''))}`,
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Starting soon', 'TRIGGER:-PT30M', 'END:VALARM', 'END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' }));
    const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function until(iso) {
    const ms = new Date(iso) - Date.now(); if (ms <= 0) return 'now';
    const m = Math.floor(ms / 6e4), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
    return d ? `in ${d}d ${h}h` : h ? `in ${h}h ${m % 60}m` : `in ${m}m`;
  }
  async function eventsTab(body, live) {
    const { data, error } = await P.sb.from('events').select('*').gte('starts_at', new Date(Date.now() - 7 * 864e5).toISOString()).order('starts_at').limit(60);
    if (!live()) return;
    if (error) return dbMissing(error) ? P.setupNotice(body) : (body.innerHTML = '<p class="text-sm text-red-400">Could not load events.</p>');
    const now = Date.now();
    const ev = (data || []).filter(e => (e.ends_at ? new Date(e.ends_at) : new Date(new Date(e.starts_at).getTime() + 36e5)) >= now);
    body.innerHTML = ev.length ? `<div class="flex justify-end mb-2"><button type="button" id="icsAll" class="${btn}">📅 Export all (.ics)</button></div><div class="space-y-2">
      ${ev.map(e => { const liveNow = new Date(e.starts_at) <= now; return `<div class="${card} p-4 flex flex-wrap items-center gap-3">
        <div class="flex-1 min-w-0"><div class="font-semibold">${esc(e.title)} ${liveNow ? '<span class="ml-1 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-semibold">LIVE</span>' : ''}</div>
        <div class="text-xs text-slate-400">${esc(new Date(e.starts_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }))}${e.ends_at ? ' → ' + esc(new Date(e.ends_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })) : ''} · ${liveNow ? 'happening now' : until(e.starts_at)}</div>
        ${e.description ? `<p class="text-sm text-slate-300 mt-1">${esc(e.description)}</p>` : ''}</div>
        ${safeUrl(e.url) ? `<a href="${esc(e.url)}" target="_blank" rel="noopener noreferrer" class="${btn}">Details ↗</a>` : ''}
        <button type="button" class="${btn}" data-ics="${e.id}">📅 Add to calendar</button></div>`; }).join('')}</div>`
      : `<div class="${card} p-8 text-center text-slate-400">No upcoming events right now.</div>`;
    const all = body.querySelector('#icsAll'); if (all) all.onclick = () => downloadIcs(ev, 'pokedex-world-events.ics');
    body.querySelectorAll('[data-ics]').forEach(b => b.onclick = () => downloadIcs(ev.filter(e => String(e.id) === b.dataset.ics), 'event.ics'));
  }

  async function suggestionsTab(body, live) {
    const load = async () => {
      const { data, error } = await P.sb.from('suggestions').select('id,user_id,text,status,created_at,profiles(username),suggestion_votes(user_id)').order('created_at', { ascending: false }).limit(100);
      if (!live()) return;
      if (error) return dbMissing(error) ? P.setupNotice(body) : (body.innerHTML = '<p class="text-sm text-red-400">Could not load suggestions.</p>');
      const rows = (data || []).map(s => ({ ...s, votes: s.suggestion_votes.length, mine: P.user && s.suggestion_votes.some(v => v.user_id === P.user.id) }))
        .sort((a, b) => b.votes - a.votes || new Date(b.created_at) - new Date(a.created_at));
      const chip = { open: 'bg-slate-700 text-slate-300', planned: 'bg-indigo-500/20 text-indigo-300', done: 'bg-emerald-500/20 text-emerald-300', declined: 'bg-red-500/20 text-red-300' };
      body.innerHTML = `${P.user ? `<form id="sugForm" class="${card} p-4 mb-4 flex flex-col sm:flex-row gap-2"><input id="sugText" class="${input}" maxlength="500" minlength="5" required placeholder="Suggest a feature or improvement…"><button class="${btnP} sm:w-28" type="submit">Post</button></form>`
        : `<div class="${card} p-4 mb-4 text-sm text-slate-400 flex items-center justify-between">Log in to post and vote. <button type="button" id="sugLogin" class="${btnP}">Log in</button></div>`}
        <div class="space-y-2">${rows.map(s => `<div class="${card} p-4 flex gap-3">
          <button type="button" data-vote="${s.id}" aria-pressed="${!!s.mine}" class="flex flex-col items-center justify-center w-12 rounded-xl border ${s.mine ? 'bg-indigo-600 border-indigo-500' : 'bg-slate-900 border-slate-700 hover:border-slate-500'}"><span aria-hidden="true">▲</span><span class="text-sm font-semibold">${s.votes}</span></button>
          <div class="flex-1 min-w-0"><p class="text-sm break-words">${esc(s.text)}</p>
          <div class="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500"><span class="px-1.5 py-0.5 rounded ${chip[s.status]}">${s.status}</span><span>@${esc(s.profiles?.username || '?')} · ${ago(s.created_at)}</span>
            ${P.isStaff ? `<select data-status="${s.id}" aria-label="Status" class="bg-slate-900 border border-slate-700 rounded px-1 py-0.5">${['open', 'planned', 'done', 'declined'].map(x => `<option ${x === s.status ? 'selected' : ''}>${x}</option>`).join('')}</select>` : ''}
            ${P.user && (P.isStaff || s.user_id === P.user.id) ? `<button type="button" data-sdel="${s.id}" class="hover:text-red-400">Delete</button>` : ''}</div></div></div>`).join('') || '<p class="text-sm text-slate-500">No suggestions yet — be the first.</p>'}</div>`;
      const lg = body.querySelector('#sugLogin'); if (lg) lg.onclick = () => P.openLogin();
      const f = body.querySelector('#sugForm');
      if (f) f.onsubmit = async (e) => { e.preventDefault(); const { error: er } = await P.sb.from('suggestions').insert({ text: body.querySelector('#sugText').value.trim() }); if (er) showToast('Could not post'); else load(); };
      body.querySelectorAll('[data-vote]').forEach(b => b.onclick = async () => {
        if (!P.user) return P.openLogin();
        const id = Number(b.dataset.vote);
        const on = b.getAttribute('aria-pressed') === 'true';
        const r = on ? await P.sb.from('suggestion_votes').delete().eq('suggestion_id', id).eq('user_id', P.user.id) : await P.sb.from('suggestion_votes').insert({ suggestion_id: id });
        if (!r.error) load();
      });
      body.querySelectorAll('[data-status]').forEach(s => s.onchange = async () => { const r = await P.sb.from('suggestions').update({ status: s.value }).eq('id', Number(s.dataset.status)); if (!r.error) load(); });
      body.querySelectorAll('[data-sdel]').forEach(b => b.onclick = async () => { if (confirm('Delete this suggestion?')) { const r = await P.sb.from('suggestions').delete().eq('id', Number(b.dataset.sdel)); if (!r.error) load(); } });
    };
    load();
  }
})();
