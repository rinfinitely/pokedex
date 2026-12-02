/**
 * pokedex.world — moderation & admin panel (moderators and admins only).
 * Mods: overview, reports, appeals, users (ban/unban), log. Admins also: roles, badges, announcements, events.
 * Every action is enforced in the database (see social.sql); hiding buttons here is only cosmetic.
 */
(function () {
  const P = window.PDX;
  const { $, escapeHtml: esc, showToast } = P;
  const { card, btn, btnP, input } = P.ui;

  const isAdmin = () => !!(P.me && P.me.is_admin);
  const likeEsc = (s) => s.replace(/[\\%_]/g, '\\$&');

  // ---------- ban dialog (also used from profiles) ----------
  P.banDialog = function (p, done) {
    const banned = P.isBanned(p);
    const m = P.modal(banned
      ? `<h2 class="font-semibold mb-2">Unban @${esc(p.username)}?</h2><div class="flex justify-end gap-2"><button class="${btn}" data-x>Cancel</button><button class="${btnP}" id="unbanGo">Unban</button></div>`
      : `<h2 class="font-semibold mb-3">Ban @${esc(p.username)}</h2>
         <label class="text-[11px] text-slate-500" for="banDur">Duration</label>
         <select id="banDur" class="${input} mb-3"><option value="24">24 hours</option><option value="168">7 days</option><option value="720">30 days</option><option value="">Permanent</option></select>
         <label class="text-[11px] text-slate-500" for="banWhy">Reason (shown to the user)</label>
         <input id="banWhy" maxlength="200" class="${input} mb-3" placeholder="e.g. spam in chat">
         <div class="flex justify-end gap-2"><button class="${btn}" data-x>Cancel</button><button class="${btnP} !bg-red-600 hover:!bg-red-500" id="banGo">Ban</button></div>`);
    m.querySelectorAll('[data-x]').forEach(b => b.onclick = P.closeModal);
    const run = async (promise) => {
      const { error } = await promise;
      if (error) { showToast(error.message || 'Failed'); return; }
      P.closeModal(); showToast(banned ? 'User unbanned' : 'User banned'); done && done();
    };
    if (banned) m.querySelector('#unbanGo').onclick = () => run(P.sb.rpc('mod_unban', { target: p.user_id }));
    else m.querySelector('#banGo').onclick = () => {
      const h = m.querySelector('#banDur').value;
      run(P.sb.rpc('mod_ban', { target: p.user_id, hours: h === '' ? null : Number(h), reason: m.querySelector('#banWhy').value.trim() }));
    };
  };

  // ---------- panel ----------
  P.views.admin = async function (root, route, live) {
    if (!P.user) return P.needLogin(root, 'use moderation tools');
    if (!P.socialReady) return P.setupNotice(root);
    if (!P.isStaff) { root.innerHTML = `<div class="${card} p-10 text-center"><p class="font-semibold">Moderators and admins only</p></div>`; return; }
    const TABS = [['overview', 'Overview'], ['reports', 'Reports'], ['appeals', 'Appeals'], ['users', 'Users'], ['log', 'Log']];
    if (isAdmin()) TABS.push(['announce', 'Announcements'], ['events', 'Events'], ['badges', 'Badges']);
    let tab = sessionStorage.getItem('pdx-admin-tab') || 'overview';
    if (!TABS.some(t => t[0] === tab)) tab = 'overview';
    root.innerHTML = `<h1 class="text-lg font-semibold mb-3">${isAdmin() ? 'Admin' : 'Moderation'} panel</h1><div id="aTabs" class="flex flex-wrap gap-1 mb-4"></div><div id="aBody"></div>`;
    const body = root.querySelector('#aBody');
    const draw = async () => {
      root.querySelector('#aTabs').innerHTML = TABS.map(([k, l]) => `<button type="button" data-a="${k}" class="tab-btn px-3 py-1.5 rounded-lg text-xs font-medium ${tab === k ? 'active' : 'bg-slate-800/50 text-slate-400'}">${l}</button>`).join('');
      body.innerHTML = '<p class="py-8 text-center text-sm text-slate-500">Loading…</p>';
      try { await SECTIONS[tab](body, draw); } catch (e) { console.error(e); body.innerHTML = `<p class="text-sm text-red-400">${esc(e.message || 'Error')}</p>`; }
    };
    root.querySelector('#aTabs').onclick = (e) => { const b = e.target.closest('[data-a]'); if (b) { tab = b.dataset.a; sessionStorage.setItem('pdx-admin-tab', tab); draw(); } };
    draw();
  };

  const row = (inner) => `<div class="${card} p-3 flex flex-wrap items-center gap-3">${inner}</div>`;
  const when = (iso) => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  const must = (r) => { if (r.error) throw r.error; return r.data; };

  const SECTIONS = {
    async overview(body) {
      const s = must(await P.sb.rpc('admin_stats'));
      const t = (l, v) => `<div class="${card} p-4 text-center"><div class="text-2xl font-bold">${Number(v || 0).toLocaleString()}</div><div class="text-[10px] uppercase tracking-wider text-slate-500 mt-1">${l}</div></div>`;
      body.innerHTML = `<div class="grid grid-cols-2 sm:grid-cols-4 gap-3">${t('Trainers', s.users)}${t('New (7 days)', s.new_7d)}${t('Active (24 h)', s.active_24h)}${t('Chat messages (24 h)', s.messages_24h)}
        ${t('Banned now', s.banned)}${t('Open reports', s.open_reports)}${t('Open appeals', s.open_appeals)}</div>
        <p class="text-xs text-slate-500 mt-3">“Active” counts accounts whose progress synced in the last 24 hours.</p>`;
    },

    async reports(body, redraw) {
      const data = must(await P.sb.from('content_reports').select('id,reason,message_id,message_text,target_user,created_at,reporter:profiles!reporter_id(username),target:profiles!target_user(user_id,username,banned_until,is_admin,is_mod)')
        .eq('status', 'open').order('created_at', { ascending: false }).limit(50));
      body.innerHTML = `<div class="space-y-2">${data.map(r => row(`
        <div class="flex-1 min-w-[220px]"><div class="text-sm"><b>${esc(r.reason)}</b></div>
          ${r.message_text ? `<div class="text-xs text-slate-400 mt-1 break-words">Message: “${esc(r.message_text)}”</div>` : ''}
          <div class="text-[11px] text-slate-500 mt-1">by @${esc(r.reporter?.username || '?')} · about ${r.target ? `<a href="/u/${encodeURIComponent(r.target.username)}" data-link class="text-indigo-300 hover:underline">@${esc(r.target.username)}</a>` : 'unknown'} · ${P.ago(r.created_at)}</div></div>
        <div class="flex flex-wrap gap-1">
          ${r.message_id ? `<button class="${btn}" data-delmsg="${r.id}:${r.message_id}">Delete message</button>` : ''}
          ${r.target ? `<button class="${btn}" data-ban="${r.id}">${P.isBanned(r.target) ? 'Unban' : 'Ban…'}</button>` : ''}
          <button class="${btn}" data-res="${r.id}:resolved">Resolve</button><button class="${btn}" data-res="${r.id}:dismissed">Dismiss</button></div>`)).join('') || '<p class="text-sm text-slate-500 py-6 text-center">No open reports 🎉</p>'}</div>`;
      body.onclick = async (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.res) { const [id, st] = b.dataset.res.split(':'); await P.sb.from('content_reports').update({ status: st, resolved_by: P.user.id }).eq('id', Number(id)); redraw(); }
        if (b.dataset.delmsg) { const [id, mid] = b.dataset.delmsg.split(':'); await P.sb.from('chat_messages').delete().eq('id', Number(mid)); await P.sb.from('content_reports').update({ status: 'resolved', resolved_by: P.user.id }).eq('id', Number(id)); redraw(); }
        if (b.dataset.ban) { const r = data.find(x => String(x.id) === b.dataset.ban); P.banDialog(r.target, redraw); }
      };
    },

    async appeals(body, redraw) {
      const data = must(await P.sb.from('ban_appeals').select('id,text,created_at,user_id,profiles(username)').eq('status', 'open').order('created_at').limit(50));
      body.innerHTML = `<div class="space-y-2">${data.map(a => row(`<div class="flex-1 min-w-[220px]"><div class="text-sm break-words">${esc(a.text)}</div>
        <div class="text-[11px] text-slate-500 mt-1">@${esc(a.profiles?.username || '?')} · ${P.ago(a.created_at)}</div></div>
        <div class="flex gap-1"><button class="${btnP}" data-acc="${a.id}">Accept (unban)</button><button class="${btn}" data-rej="${a.id}">Reject</button></div>`)).join('') || '<p class="text-sm text-slate-500 py-6 text-center">No open appeals</p>'}</div>`;
      body.onclick = async (e) => {
        const b = e.target.closest('button'); if (!b) return;
        const id = Number(b.dataset.acc || b.dataset.rej); if (!id) return;
        const { error } = await P.sb.rpc('resolve_appeal', { appeal: id, accept: !!b.dataset.acc });
        if (error) showToast(error.message); redraw();
      };
    },

    async users(body, redraw) {
      body.innerHTML = `<input id="uQ" type="search" placeholder="Search username…" class="${input} mb-3" autocomplete="off"><div id="uList" class="space-y-2"></div>`;
      const list = body.querySelector('#uList');
      let cache = [];
      const show = async (q) => {
        let query = P.sb.from('profiles').select(P.PCOLS).order('created_at', { ascending: false }).limit(30);
        if (q) query = query.ilike('username', likeEsc(q) + '%');
        cache = must(await query);
        const badges = isAdmin() ? must(await P.sb.from('badges').select('id,name,emoji')) : [];
        list.innerHTML = cache.map(u => row(`
          <div class="flex items-center gap-3 flex-1 min-w-[200px]">${P.avatar(u, 36)}<div class="min-w-0"><a href="/u/${encodeURIComponent(u.username)}" data-link class="font-medium hover:underline">@${esc(u.username)}</a>
            <div class="text-[11px] text-slate-500">${u.is_admin ? 'admin' : u.is_mod ? 'moderator' : 'member'} · joined ${new Date(u.created_at).toLocaleDateString()}${P.isBanned(u) ? ` · <span class="text-red-300">banned until ${new Date(u.banned_until).getFullYear() >= 9000 ? 'forever' : when(u.banned_until)}</span>` : ''}</div></div></div>
          <div class="flex flex-wrap gap-1 items-center">
            ${u.user_id !== P.user.id && !u.is_admin && (isAdmin() || !u.is_mod) ? `<button class="${btn}" data-ban="${u.user_id}">${P.isBanned(u) ? 'Unban' : 'Ban…'}</button>` : ''}
            ${isAdmin() && u.user_id !== P.user.id ? `<select data-role="${u.user_id}" aria-label="Role" class="${input} !w-auto !py-1.5 text-xs">${['none', 'mod', 'admin'].map(r => `<option value="${r}" ${(u.is_admin ? 'admin' : u.is_mod ? 'mod' : 'none') === r ? 'selected' : ''}>${r === 'none' ? 'member' : r}</option>`).join('')}</select>
              <select data-grant="${u.user_id}" aria-label="Give badge" class="${input} !w-auto !py-1.5 text-xs"><option value="">+ badge</option>${badges.map(b => `<option value="${esc(b.id)}">${esc(b.emoji)} ${esc(b.name)}</option>`).join('')}</select>` : ''}
          </div>`)).join('') || '<p class="text-sm text-slate-500 py-4 text-center">No users found</p>';
      };
      body.querySelector('#uQ').addEventListener('input', P.debounce((e) => show(e.target.value.trim()).catch(console.error), 250));
      list.onclick = (e) => { const b = e.target.closest('[data-ban]'); if (b) P.banDialog(cache.find(u => u.user_id === b.dataset.ban), () => show(body.querySelector('#uQ').value.trim())); };
      list.onchange = async (e) => {
        const s = e.target;
        if (s.dataset.role) { const { error } = await P.sb.rpc('admin_set_role', { target: s.dataset.role, role: s.value }); showToast(error ? error.message : 'Role updated'); show(body.querySelector('#uQ').value.trim()); }
        if (s.dataset.grant && s.value) { const { error } = await P.sb.from('user_badges').upsert({ user_id: s.dataset.grant, badge_id: s.value }); showToast(error ? error.message : 'Badge given'); s.value = ''; }
      };
      await show('');
    },

    async log(body) {
      const data = must(await P.sb.from('mod_actions').select('*').order('id', { ascending: false }).limit(100));
      body.innerHTML = `<div class="space-y-1.5">${data.map(a => `<div class="text-xs ${card} px-3 py-2"><b>${esc(a.actor_name || '?')}</b> → ${esc(a.action)} <b>${esc(a.target_name || '')}</b> <span class="text-slate-500">${esc(a.detail || '')} · ${when(a.created_at)}</span></div>`).join('') || '<p class="text-sm text-slate-500 text-center py-6">Nothing logged yet</p>'}</div>`;
    },

    async announce(body, redraw) {
      const data = must(await P.sb.from('announcements').select('*').order('id', { ascending: false }).limit(20));
      body.innerHTML = `<form id="annF" class="${card} p-4 mb-4 space-y-2"><input id="annT" class="${input}" maxlength="300" required placeholder="Announcement text (shown as a banner to everyone)">
        <div class="grid sm:grid-cols-2 gap-2"><div><label class="text-[11px] text-slate-500" for="annS">Show from (optional)</label><input id="annS" type="datetime-local" class="${input}"></div>
        <div><label class="text-[11px] text-slate-500" for="annE">Hide after (optional)</label><input id="annE" type="datetime-local" class="${input}"></div></div>
        <button class="${btnP}" type="submit">Publish</button></form>
        <div class="space-y-2">${data.map(a => row(`<div class="flex-1 min-w-0 text-sm break-words">${esc(a.text)}<div class="text-[11px] text-slate-500">${when(a.starts_at)}${a.ends_at ? ' → ' + when(a.ends_at) : ''}</div></div><button class="${btn}" data-del="${a.id}">Delete</button>`)).join('')}</div>`;
      body.querySelector('#annF').onsubmit = async (e) => {
        e.preventDefault();
        const s = body.querySelector('#annS').value, en = body.querySelector('#annE').value;
        const r = await P.sb.from('announcements').insert({ text: body.querySelector('#annT').value.trim(), starts_at: s ? new Date(s).toISOString() : new Date().toISOString(), ends_at: en ? new Date(en).toISOString() : null });
        showToast(r.error ? r.error.message : 'Published'); redraw();
      };
      body.onclick = async (e) => { const b = e.target.closest('[data-del]'); if (b) { await P.sb.from('announcements').delete().eq('id', Number(b.dataset.del)); redraw(); } };
    },

    async events(body, redraw) {
      const data = must(await P.sb.from('events').select('*').order('starts_at', { ascending: false }).limit(30));
      body.innerHTML = `<form id="evF" class="${card} p-4 mb-4 grid sm:grid-cols-2 gap-2">
        <input id="evT" class="${input} sm:col-span-2" maxlength="80" required placeholder="Event title">
        <div><label class="text-[11px] text-slate-500" for="evS">Starts</label><input id="evS" type="datetime-local" required class="${input}"></div>
        <div><label class="text-[11px] text-slate-500" for="evE">Ends (optional)</label><input id="evE" type="datetime-local" class="${input}"></div>
        <input id="evD" class="${input} sm:col-span-2" maxlength="300" placeholder="Description (optional)"><input id="evU" class="${input} sm:col-span-2" maxlength="300" placeholder="Link, https://… (optional)">
        <button class="${btnP} sm:col-span-2" type="submit">Add event</button></form>
        <div class="space-y-2">${data.map(ev => row(`<div class="flex-1 min-w-0 text-sm"><b>${esc(ev.title)}</b><div class="text-[11px] text-slate-500">${when(ev.starts_at)}${ev.ends_at ? ' → ' + when(ev.ends_at) : ''}</div></div><button class="${btn}" data-del="${ev.id}">Delete</button>`)).join('')}</div>`;
      body.querySelector('#evF').onsubmit = async (e) => {
        e.preventDefault();
        const g = (id) => body.querySelector('#' + id).value.trim();
        const url = g('evU');
        if (url && !/^https:\/\//i.test(url)) return showToast('Link must start with https://');
        const r = await P.sb.from('events').insert({ title: g('evT'), starts_at: new Date(g('evS')).toISOString(), ends_at: g('evE') ? new Date(g('evE')).toISOString() : null, description: g('evD') || null, url: url || null });
        showToast(r.error ? r.error.message : 'Event added'); redraw();
      };
      body.onclick = async (e) => { const b = e.target.closest('[data-del]'); if (b) { await P.sb.from('events').delete().eq('id', Number(b.dataset.del)); redraw(); } };
    },

    async badges(body, redraw) {
      const data = must(await P.sb.from('badges').select('*').order('created_at'));
      body.innerHTML = `<form id="bgF" class="${card} p-4 mb-4 grid sm:grid-cols-4 gap-2">
        <input id="bgI" class="${input}" maxlength="30" required pattern="[a-z0-9_\\-]{2,30}" placeholder="id (e.g. beta-tester)"><input id="bgN" class="${input}" maxlength="40" required placeholder="Name">
        <input id="bgE" class="${input}" maxlength="8" placeholder="Emoji 🏅"><input id="bgD" class="${input}" maxlength="200" placeholder="Description">
        <button class="${btnP} sm:col-span-4" type="submit">Create badge</button></form>
        <div class="space-y-2">${data.map(b => row(`<div class="flex-1 min-w-0 text-sm">${esc(b.emoji)} <b>${esc(b.name)}</b> <span class="text-slate-500 text-xs">${esc(b.id)} — ${esc(b.description)}</span></div><button class="${btn}" data-del="${esc(b.id)}">Delete</button>`)).join('')}</div>
        <p class="text-xs text-slate-500 mt-3">Give a badge to someone from the Users tab.</p>`;
      body.querySelector('#bgF').onsubmit = async (e) => {
        e.preventDefault();
        const g = (id) => body.querySelector('#' + id).value.trim();
        const r = await P.sb.from('badges').insert({ id: g('bgI'), name: g('bgN'), emoji: g('bgE') || '🏅', description: g('bgD') });
        showToast(r.error ? r.error.message : 'Badge created'); redraw();
      };
      body.onclick = async (e) => { const b = e.target.closest('[data-del]'); if (b && confirm('Delete this badge for everyone?')) { await P.sb.from('badges').delete().eq('id', b.dataset.del); redraw(); } };
    },
  };
})();
