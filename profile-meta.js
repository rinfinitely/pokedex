/* profile-meta.js — timezone + preferred languages on profiles */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function loadMeta(uid) {
  const sb = window.__pdxSb || window.PDX_SB;
  if (!sb || !uid) return {};
  try {
    const { data } = await sb.from('trainer_cards').select('timezone,languages').eq('user_id', uid).maybeSingle();
    return data || {};
  } catch { return {}; }
}

async function saveMeta(fields) {
  const sb = window.__pdxSb || window.PDX_SB;
  const user = window.PDX_USER || null;
  // try get user from chat
  let uid = null;
  try { const { data: { session } } = await sb.auth.getSession(); uid = session && session.user && session.user.id; } catch {}
  if (!sb || !uid) return { error: 'Log in first' };
  const { error } = await sb.from('trainer_cards').update(fields).eq('user_id', uid);
  return { error };
}

async function injectProfileMeta() {
  const host = $('#profileHolder');
  if (!host || host.querySelector('.profMeta') || host.dataset.metaBusy === '1') return;
  host.dataset.metaBusy = '1';
  const uid = host.dataset.uid;
  const uname = host.dataset.username;
  if (!uid) { host.dataset.metaBusy = ''; return; }
  const meta = await loadMeta(uid);
  const el = document.createElement('div');
  el.className = 'profMeta';
  const tz = meta.timezone || '';
  const lang = meta.languages || '';
  const localTime = z => { try { return new Intl.DateTimeFormat([], { timeZone: z, hour: 'numeric', minute: '2-digit' }).format(new Date()); } catch { return ''; } };
  const lt = tz ? localTime(tz) : '';
  el.innerHTML = `<div class="profMetaRow">
    ${tz ? `<span class="profChip" title="Timezone">🕒 ${esc(tz)}${lt ? ` <em>· ${esc(lt)} their time</em>` : ''}</span>` : ''}
    ${lang ? `<span class="profChip" title="Languages">💬 ${esc(lang)}</span>` : ''}
  </div>`;
  // edit for self
  let me = false;
  try {
    const sb = window.__pdxSb || window.PDX_SB;
    const { data: { session } } = await sb.auth.getSession();
    me = !!(session && session.user && session.user.id === uid);
  } catch {}
  if (me) {
    el.querySelector('.profMetaRow').insertAdjacentHTML('beforeend', `<button type="button" class="profChip profChipEdit" id="editMetaBtn" title="Edit timezone / languages">✎ ${tz || lang ? 'Edit' : 'Add timezone / languages'}</button>`);
  }
  // its own row under the header card (the header's inner blocks are absolutely positioned, so anything appended inside overlaps the name/badges)
  const shell = host.querySelector('.profileShell');
  if (shell) shell.insertAdjacentElement('afterend', el); else host.appendChild(el);
  host.dataset.metaBusy = '';
  const btn = el.querySelector('#editMetaBtn');
  if (btn) btn.onclick = async () => {
    const timezone = prompt('Timezone (e.g. America/Chicago, EST, GMT+1)', tz || '');
    if (timezone === null) return;
    const languages = prompt('Languages you chat in (e.g. English, Spanish)', lang || '');
    if (languages === null) return;
    const { error } = await saveMeta({ timezone: String(timezone).slice(0, 60), languages: String(languages).slice(0, 80) });
    if (error) alert(error.message || error);
    else { el.remove(); injectProfileMeta(); }
  };
}

const mo = new MutationObserver(() => injectProfileMeta());
mo.observe(document.documentElement, { childList: true, subtree: true });
setTimeout(injectProfileMeta, 1000);
})();
