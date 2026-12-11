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
  if (!host || host.querySelector('.profMeta')) return;
  const uid = host.dataset.uid;
  const uname = host.dataset.username;
  if (!uid) return;
  const meta = await loadMeta(uid);
  const el = document.createElement('div');
  el.className = 'profMeta';
  const tz = meta.timezone || '';
  const lang = meta.languages || '';
  el.innerHTML = `<div class="profMetaRow">
    ${tz ? `<span title="Timezone">🕒 ${esc(tz)}</span>` : ''}
    ${lang ? `<span title="Languages">💬 ${esc(lang)}</span>` : ''}
  </div>`;
  // edit for self
  let me = false;
  try {
    const sb = window.__pdxSb || window.PDX_SB;
    const { data: { session } } = await sb.auth.getSession();
    me = !!(session && session.user && session.user.id === uid);
  } catch {}
  if (me) {
    el.innerHTML += `<button type="button" class="xbtn" id="editMetaBtn" style="margin-top:6px">Edit timezone / languages</button>`;
  }
  const anchor = host.querySelector('#rightProfile') || host.querySelector('.profileShell') || host;
  anchor.appendChild(el);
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
