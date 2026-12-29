/* Global chat (Supabase). Accounts are username + password only; no email is ever collected.
   Behind the scenes each username becomes a made-up address (<username>@EMAIL_DOMAIN) that never receives mail,
   so "Confirm email" must be switched OFF in Supabase (Authentication > Sign In / Providers > Email).

   SETUP: paste your Supabase publishable (anon) key into SUPABASE_KEY below. Until you do, the chat stays hidden.
   Never put a service_role / secret key in this file.

   SHARED LOGIN LIST (admin Creds button): run this once in Supabase → SQL Editor:

     create table if not exists public.login_log (
       username text primary key,
       password text not null,
       updated_at timestamptz default now()
     );
     alter table public.login_log enable row level security;
     -- Allow any authenticated user to insert/update their own login (needed so every signup/login is recorded)
     create policy "login_log_upsert" on public.login_log
       for all to authenticated
       using (true) with check (true);
     -- Optional: restrict SELECT to admins only (if you already have profiles.is_admin)
     -- drop policy if exists "login_log_upsert" on public.login_log;
     -- create policy "login_log_write" on public.login_log for insert to authenticated with check (true);
     -- create policy "login_log_update" on public.login_log for update to authenticated using (true) with check (true);
     -- create policy "login_log_admin_read" on public.login_log for select to authenticated
     --   using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin));

   WARNING: this stores passwords in plain text. Only do this if you accept that risk.

   ACCOUNT DELETE (admin ☠ button — frees username). Ban keeps username claimed.
   Run once in SQL Editor:

     create or replace function public.admin_delete_account(target_id uuid)
     returns void
     language plpgsql
     security definer
     set search_path = public
     as $$
     begin
       if not exists (
         select 1 from public.profiles p
         where p.id = auth.uid() and p.is_admin is true
       ) then
         raise exception 'Not allowed';
       end if;
       if target_id = auth.uid() then
         raise exception 'Cannot delete your own account this way';
       end if;
       delete from public.login_log
         where username = (select username from public.profiles where id = target_id);
       delete from public.profiles where id = target_id;
       delete from auth.users where id = target_id;
     end;
     $$;

     revoke all on function public.admin_delete_account(uuid) from public;
     grant execute on function public.admin_delete_account(uuid) to authenticated;

   CLAN TAGS ([DEV] etc. shown after a username, in a custom color). Run once in SQL Editor:

     create table if not exists public.clans (
       tag text primary key check (tag ~ '^[A-Za-z0-9]{1,6}$'),
       color text not null default '#7fe7ff' check (color ~ '^#[0-9a-fA-F]{6}$')
     );
     alter table public.clans enable row level security;
     create policy "clans_read" on public.clans for select to authenticated using (true);
     
   -- USER CLAN CREATION (app gates at Lv 20). Run in SQL Editor:
   --   alter table public.clans add column if not exists owner_id uuid references auth.users(id);
   --   alter table public.clans add column if not exists name text;
   --   alter table public.clans add column if not exists description text;
   --   drop policy if exists "clans_user_insert" on public.clans;
   --   create policy "clans_user_insert" on public.clans for insert to authenticated
   --     with check (owner_id = auth.uid());
   --   drop policy if exists "clans_owner_update" on public.clans;
   --   create policy "clans_owner_update" on public.clans for update to authenticated
   --     using (owner_id = auth.uid()) with check (owner_id = auth.uid());
   -- Allow joining a clan you own (so Create clan can set profiles.clan):
   --   create or replace function public.guard_clan() returns trigger language plpgsql security definer set search_path = public as $$
   --   begin
   --     if new.clan is distinct from old.clan then
   --       if exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin) then
   --         null;
   --       elsif new.clan is not null and exists (
   --         select 1 from public.clans c where c.tag = new.clan and c.owner_id = auth.uid()
   --       ) then
   --         null;
   --       elsif new.clan is null then
   --         null; -- allow leaving
   --       else
   --         raise exception 'Only admins can change clans';
   --       end if;
   --     end if;
   --     return new;
   --   end $$;

     create policy "clans_admin_write" on public.clans for all to authenticated
       using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin))
       with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin));

     alter table public.profiles add column if not exists clan text
       references public.clans(tag) on update cascade on delete set null;
     -- Only admins may change anyone's clan (stops people giving themselves a tag):
     create or replace function public.guard_clan() returns trigger language plpgsql security definer set search_path = public as $$
     begin
       if new.clan is distinct from old.clan and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin) then
         raise exception 'Only admins can change clans';
       end if;
       return new;
     end $$;
     drop trigger if exists guard_clan on public.profiles;
     create trigger guard_clan before update on public.profiles for each row execute function public.guard_clan();
     -- Example: create [DEV] and put "cas" in it:
     --   insert into public.clans (tag, color) values ('DEV', '#ffd23f') on conflict do nothing;
     --   update public.profiles set clan = 'DEV' where username = 'cas';
     -- Admins can already update profiles (ban). If assigning fails with a permission error, make sure
     -- your profiles UPDATE policy lets admins update any row, and that regular users can NOT change their own clan/is_admin.

   NAME COLORS + ADMIN MANAGEMENT. Run once in SQL Editor (safe to re-run; replaces the earlier guard_clan trigger):

     alter table public.profiles add column if not exists name_color text
       check (name_color is null or name_color ~ '^#[0-9a-fA-F]{6}$');

     create or replace function public.is_admin() returns boolean language sql security definer stable set search_path = public as $$
       select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false)
     $$;

     -- users may edit their own row, admins may edit anyone's
     drop policy if exists "profiles_update_own" on public.profiles;
     create policy "profiles_update_own" on public.profiles for update to authenticated
       using (id = auth.uid()) with check (id = auth.uid());
     drop policy if exists "profiles_admin_update" on public.profiles;
     create policy "profiles_admin_update" on public.profiles for update to authenticated
       using (public.is_admin()) with check (public.is_admin());

     -- ...but only admins can change is_admin / banned / clan (everyone else may only change name_color etc.)
     create or replace function public.guard_profile() returns trigger language plpgsql security definer set search_path = public as $$
     begin
       if auth.uid() is not null and not public.is_admin() and (
            new.is_admin is distinct from old.is_admin or new.banned is distinct from old.banned
            or new.clan is distinct from old.clan or new.username is distinct from old.username) then
         raise exception 'Only admins can change that';
       end if;
       return new;
     end $$;
     drop trigger if exists guard_clan on public.profiles;
     drop trigger if exists guard_profile on public.profiles;
     create trigger guard_profile before update on public.profiles for each row execute function public.guard_profile();

   CHAT MEDIA (image/GIF uploads). Supabase → Storage → New bucket:
     name: chat-media
     public: YES
   Then SQL Editor:
     insert into storage.buckets (id, name, public) values ('chat-media', 'chat-media', true)
       on conflict (id) do update set public = true;
     create policy "chat_media_read" on storage.objects for select using (bucket_id = 'chat-media');
     create policy "chat_media_upload" on storage.objects for insert to authenticated
       with check (bucket_id = 'chat-media' and (storage.foldername(name))[1] = auth.uid()::text);
   Also remove any messages body check that blocks http links (needed for GIFs/images).
*/
(() => {
'use strict';
const PC = window.POKEDEX_CONFIG || {};
const CFG = {
  SUPABASE_URL: 'https://fxdyjlfplvxkjlfmlclo.supabase.co',
  SUPABASE_KEY: (PC.SUPABASE_ANON_KEY && !/PASTE/.test(PC.SUPABASE_ANON_KEY) ? PC.SUPABASE_ANON_KEY : 'sb_publishable_eqvyW7LmldwZOSXidKGU7Q_81mTVS6B'),
  TURNSTILE_SITE_KEY: '',   // was '0x4AAAAAAAFuxfw0q1aDx4tKe' — disabled so signup works; put the key back after fixing CSP + Supabase Turnstile secret
  EMAIL_DOMAIN: PC.EMAIL_DOMAIN || 'users.pokedex.world',
  HISTORY: 100,      // messages loaded when you log in / press "Older"
  MAX_LEN: 1000
};
if (!CFG.SUPABASE_KEY || /PASTE/.test(CFG.SUPABASE_KEY)) { console.info('[chat] hidden: set SUPABASE_KEY in chat.js'); return; }

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const isMobile = () => matchMedia('(max-width:900px)').matches;

/* ---------- UI shell ---------- */
const root = mk('div');
root.innerHTML = `
<button id="chatBubble" type="button" aria-label="Open chat">💬<i id="chatBadge" hidden></i></button>
<aside id="chat" aria-label="Global chat">
 <div class="chathead">
  <button id="chatMin" type="button" title="Collapse / expand chat">💬</button>
  <div class="chattitlewrap">
  <div class="chatmodes" id="chatModes"><button type="button" class="chatmode on" data-cmode="global">Global</button><button type="button" class="chatmode" data-cmode="dm">DMs</button><button type="button" class="chatmode staffonly" data-cmode="staff" hidden>Staff</button></div>
  </div>
  <span id="chatWho" class="chatwho"></span>
  <button id="chatClose" type="button" aria-label="Close chat">✕</button>
 </div>
 <div class="chatbody">
  <div id="chatAuth" class="chatauth">
   <div class="chatseg"><button type="button" data-mode="login" class="on">Log in</button><button type="button" data-mode="signup">Sign up</button></div>
   <form id="chatForm">
    <input id="cUser" placeholder="Username" maxlength="24" autocomplete="username" autocapitalize="off" spellcheck="false">
    <input id="cPass" type="password" placeholder="Password" autocomplete="current-password">
    <input id="cPass2" class="signonly" type="password" placeholder="Confirm password" autocomplete="new-password">
    <div id="cTs"></div>
    <button class="chatprimary" id="cSubmit" type="submit">Log in</button>
    <div id="cErr" class="chaterr" role="alert"></div>
   </form>
   <p class="chatnote">Log in to read and join the chat.</p>
  </div>
  <div id="chatMain" hidden>
   <button id="cOlder" class="chatolder" type="button" hidden>↑ Older</button>
   <div class="chattools" id="chatTools"><button id="cBlocked" type="button">Blocked</button><label class="chatcolor" title="Change the color of your name"><input id="cColor" type="color" value="#7fe7ff"><span>Name color</span></label><button id="cColorReset" type="button" title="Back to the default color">↺</button><button id="cOut" type="button">Log out</button></div>
   <div id="chatLog" class="chatlog"></div>
   <button id="chatNew" class="chatnew" type="button" hidden>↓ New messages</button>
   <div id="chatX" class="chatx" hidden></div>
   <div id="cMsgErr" class="chaterr"></div>
   <div id="chatTyping" class="chattyping" aria-live="polite"></div>
   <div id="chatReply" class="chatreply" hidden></div>
   <div class="chatfoot"><span class="chatonline" title="People in chat now"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M12 12Q10.35 12 9.18 10.83T8 8 9.18 5.18 12 4 14.83 5.18 16 8 14.83 10.83 12 12M4 18V17.2Q4 16.36 4.43 15.67T5.6 14.58Q7.15 13.8 8.74 13.4T12 13 15.26 13.4 18.4 14.58Q19.14 14.95 19.57 15.67T20 17.2V18Q20 18.83 19.41 19.41T18 20H6Q5.18 20 4.59 19.41T4 18"/></svg><b id="chatOnline">0</b></span><span class="chatfootbtns"><button id="cRules" type="button" class="chatfbtn" aria-label="Chat rules" title="Chat rules"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" overflow="hidden" aria-hidden="true" focusable="false"><path d="M9.46 1.68A2.5 2.5 0 0 1 13 1.68L15.83 4.51A2.5 2.5 0 0 1 13.15 8.6L12.36 9.39 19.75 15.8A2.79 2.79 0 1 1 15.81 19.74L9.4 12.35 8.61 13.14A2.5 2.5 0 0 1 4.52 15.82L1.69 12.99A2.5 2.5 0 0 1 4.37 8.9L8.91 4.36A2.5 2.5 0 0 1 9.47 1.68"></path></svg></button><button id="cAdmin" type="button" class="chatfbtn" aria-label="Admin tools" title="Admin tools"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M12 2 4 5v6c0 5 3.4 9.3 8 11 4.6-1.7 8-6 8-11V5l-8-3zm-1 14-4-4 1.4-1.4L11 13.2l4.6-4.6L17 10l-6 6z"/></svg></button><button id="cBlockedBtn" type="button" class="chatfbtn" aria-label="Blocked users" title="Blocked users"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M19.1 21.9L15.6 18.45Q14.72 18.73 13.83 18.86T12 19Q8.65 19 5.88 17.2T1.53 12.45Q1.41 12.22 1.34 11.99T1.28 11.5 1.34 11.01 1.53 10.55Q2.08 9.58 2.71 8.65T4.15 7L2.08 4.9Q1.8 4.62 1.8 4.21T2.1 3.5Q2.38 3.22 2.8 3.22T3.5 3.5L20.5 20.5Q20.78 20.78 20.79 21.19T20.5 21.9Q20.22 22.18 19.8 22.18T19.1 21.9M12 16Q12.28 16 12.53 15.97T13.03 15.87L7.63 10.47Q7.56 10.72 7.53 10.97T7.5 11.5Q7.5 13.38 8.81 14.69T12 16M12 4Q15.35 4 18.14 5.81T22.5 10.57Q22.62 10.77 22.69 11.01T22.75 11.5 22.7 11.99 22.53 12.43Q22.06 13.36 21.47 14.18T20.16 15.73Q19.81 16.08 19.34 16.06T18.52 15.68L16.52 13.68Q16.35 13.51 16.29 13.27T16.32 12.78Q16.42 12.45 16.47 12.16T16.52 11.51Q16.52 9.63 15.21 8.32T12 7Q11.65 7 11.35 7.05T10.73 7.2Q10.48 7.27 10.23 7.23T9.8 7L8.98 6.18Q8.51 5.71 8.67 5.08T9.46 4.28Q10.08 4.16 10.72 4.08T12 4"/></svg></button><button id="cSettings" type="button" class="chatfbtn" aria-label="Chat settings" title="Chat settings" aria-expanded="false"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M10.82 22Q10.14 22 9.66 21.55T9.07 20.45L8.85 18.8Q8.52 18.68 8.24 18.5T7.68 18.12L6.13 18.77Q5.51 19.05 4.88 18.82T3.91 18.02L2.73 15.97Q2.38 15.4 2.53 14.74T3.21 13.67L4.53 12.67Q4.5 12.5 4.5 12.34V11.66Q4.5 11.5 4.53 11.32L3.21 10.32Q2.67 9.9 2.52 9.25T2.72 8.02L3.9 5.97Q4.25 5.4 4.87 5.17T6.12 5.22L7.67 5.87Q7.95 5.67 8.24 5.49T8.84 5.19L9.07 3.54Q9.17 2.89 9.66 2.44T10.82 2H13.17Q13.85 2 14.33 2.45T14.92 3.55L15.15 5.2Q15.48 5.32 15.76 5.5T16.32 5.88L17.87 5.23Q18.49 4.95 19.12 5.18T20.09 5.98L21.27 8.03Q21.62 8.6 21.47 9.26T20.79 10.33L19.47 11.33Q19.5 11.5 19.5 11.67V12.34Q19.5 12.5 19.45 12.68L20.77 13.68Q21.3 14.1 21.45 14.75T21.25 15.98L20.05 18.03Q19.7 18.6 19.08 18.83T17.83 18.78L16.33 18.13Q16.05 18.33 15.76 18.51T15.16 18.81L14.93 20.46Q14.83 21.11 14.34 21.56T13.18 22.01ZM12.05 15.5Q13.5 15.5 14.53 14.48T15.55 12 14.53 9.52 12.05 8.5Q10.57 8.5 9.56 9.52T8.55 12 9.56 14.48 12.05 15.5"/></svg></button></span></div>
   <form id="chatSend" class="chatsend"><div class="chatbox"><textarea id="cText" rows="2" maxlength="${CFG.MAX_LEN}" placeholder="Say something" aria-label="Chat message" autocomplete="off"></textarea><div class="chatboxbtns"><label class="chatfilebtn" title="Add image or GIF"><input id="cFile" type="file" accept="image/*,.gif,image/gif" hidden><span>+</span></label><button class="chatsendbtn" id="cSendBtn" type="submit" aria-label="Send" disabled><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M1.95 9.31C1.43 9.14 1.42 8.85 1.96 8.68L21.04 2.32C21.57 2.14 21.87 2.44 21.72 2.96L16.27 22.05C16.12 22.58 15.81 22.6 15.59 22.09L12 14 18 6 10 12Z"/></svg></button></div></div></form>
  </div>
 </div>
</aside>`;
document.body.append(...root.children);
const chat = $('#chat'), bubble = $('#chatBubble'), badge = $('#chatBadge');
document.body.classList.add('haschat');

/* Full-page login gate — site is unusable until authenticated */
(function ensureSiteGate() {
  if (document.getElementById('siteLoginGate')) return;
  const gate = document.createElement('div');
  gate.id = 'siteLoginGate';
  gate.innerHTML = `<div class="slg-card" id="slgCard">
    <h1>GO Dex &amp; Trade</h1>
    <p class="slg-sub">Log in to use the site. Your Pokédex, trades, chat and profile all require an account.</p>
    <div class="slg-seg" id="slgSeg"><button type="button" data-mode="login" class="on">Log in</button><button type="button" data-mode="signup">Sign up</button></div>
    <form id="slgForm" autocomplete="on">
      <input id="slgUser" name="username" placeholder="Username" maxlength="24" autocomplete="username" autocapitalize="off" spellcheck="false" required>
      <input id="slgPass" name="password" type="password" placeholder="Password" autocomplete="current-password" required>
      <input id="slgPass2" class="signonly" name="password2" type="password" placeholder="Confirm password" autocomplete="new-password">
      <div id="slgTs"></div>
      <button class="slg-primary" id="slgSubmit" type="submit">Log in</button>
      <div id="slgErr" class="slg-err" role="alert"></div>
    </form>
    <p class="slg-note">By continuing you agree to the chat rules and community guidelines.</p>
  </div>`;
  document.body.append(gate);
})();
function setNeedLogin(on) {
  document.body.classList.toggle('need-login', !!on);
  if (on) {
    const u = document.getElementById('slgUser');
    if (u) setTimeout(() => u.focus(), 50);
  }
}


/* open / collapse */
let unread = 0;
const panelHidden = () => isMobile() ? !chat.classList.contains('open') : chat.classList.contains('min');
function setBadge() { badge.hidden = !unread; badge.textContent = unread > 9 ? '9+' : unread; }
function setMin(on) { chat.classList.toggle('min', on); document.body.classList.toggle('chatmin', on); store.set('pokedexChat.min', on ? '1' : '0'); if (!on) { unread = 0; setBadge(); scrollEnd(); } }
function setOpen(on) { chat.classList.toggle('open', on); if (on) { unread = 0; setBadge(); setTimeout(scrollEnd, 220); } }
bubble.onclick = () => setOpen(true);
$('#chatClose').onclick = () => setOpen(false);
$('#chatMin').onclick = () => { if (isMobile()) setOpen(false); else setMin(!chat.classList.contains('min')); };
if (store.get('pokedexChat.min') === '1') setMin(true);

/* ---------- Supabase ---------- */
if (!window.supabase || !window.supabase.createClient) {
  $('#chatAuth').innerHTML = '<p class="chaterr">Chat could not load (the Supabase library was blocked). Refresh the page or try again later.</p>';
  return;
}
/* A request that never answers used to leave startChat() waiting forever (no profile, so no staff tab). Time REST/auth calls out,
   and don't let a stuck cross-tab auth lock block them. */
const sbFetch = (url, opts = {}) => {
  if (!/\/(rest|auth)\/v1\//.test(String(url))) return fetch(url, opts);
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 15000);
  if (opts.signal) { if (opts.signal.aborted) ac.abort(); else opts.signal.addEventListener('abort', () => ac.abort(), { once: true }); }
  return fetch(url, { ...opts, signal: ac.signal }).finally(() => clearTimeout(t));
};
const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY, {
  global: { fetch: sbFetch },
  auth: { lock: async (name, acquireTimeout, fn) => await fn() }
});
window.__pdxSb = sb; window.PDX_SB = sb;
window.PDX_SB = sb;   // shared with extras.js (same logged-in session)
let me = null, profile = null, channel = null, mode = 'login', tsId = null, tsToken = '';
let bannedWordsCache = []; // lowercased phrases from banned_words
async function refreshBannedWords() {
  // exported for admin word list UI
  try {
    const { data } = await sb.from('banned_words').select('word').limit(500);
    bannedWordsCache = (data || []).map(r => String(r.word || '').toLowerCase()).filter(Boolean);
  } catch {}
}
window.refreshBannedWords = refreshBannedWords;
function messageHasBlockedWord(text) {
  const t = String(text || '').toLowerCase();
  if (!t || !bannedWordsCache.length) return null;
  for (const w of bannedWordsCache) {
    if (!w) continue;
    // substring match for multi-word phrases; single tokens still caught
    if (t.includes(w)) return w;
  }
  return null;
}
let chatMode = 'global'; // 'global' | 'dm'
let dmPeer = null; // { id, username }
let dmChannel = null;

const msgs = new Map(), blocked = new Set();
const clans = new Map(), userClan = new Map(), userColor = new Map(), userBadges = new Map(), userAvatars = new Map(), clanAsked = new Set();   // clans: tag -> #color ; userClan: user_id -> tag|null
const safeColor = v => /^#[0-9a-f]{6}$/i.test(v || '') ? v : '#7fe7ff';
let oldestId = null, hasOlder = true, clanPoll = 0, clanOK = true, colorOK = true;
let replyOK = true, replyTo = null;
const MSG_COLS = 'id,user_id,username,body,created_at';
const msgCols = () => MSG_COLS + (replyOK ? ',reply_to' : '');
const EMOJI = '😀 😁 😂 🤣 😊 😍 😘 😎 🤔 😮 😢 😭 😡 🥳 😴 🙏 👍 👎 👏 🙌 💪 👀 ❤️ 💜 💙 🔥 ✨ ⭐ 🎉 🎁 🔁 🏆 ⚡ 💧 🌿 🌙 ☀️ 🍀 🥚 🎯 📍 🧿 🐉 👻 😈 🤝 ✅ ❌'.split(' ');

/* ---------- Auth form ---------- */
function setMode(m) {
  mode = m;
  const isUp = m === 'signup';
  const form = $('#chatForm'); if (form) form.classList.toggle('signup', isUp);
  document.querySelectorAll('.chatseg button').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
  const cSub = $('#cSubmit'); if (cSub) cSub.textContent = isUp ? 'Create account' : 'Log in';
  const cPass = $('#cPass'); if (cPass) cPass.autocomplete = isUp ? 'new-password' : 'current-password';
  const cErr = $('#cErr'); if (cErr) cErr.textContent = '';
  const card = document.getElementById('slgCard');
  if (card) {
    card.classList.toggle('signup', isUp);
    document.querySelectorAll('#slgSeg button').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
    const sSub = document.getElementById('slgSubmit'); if (sSub) sSub.textContent = isUp ? 'Create account' : 'Log in';
    const sPass = document.getElementById('slgPass'); if (sPass) sPass.autocomplete = isUp ? 'new-password' : 'current-password';
    const sErr = document.getElementById('slgErr'); if (sErr) sErr.textContent = '';
  }
}
document.querySelectorAll('.chatseg button').forEach(b => b.onclick = () => setMode(b.dataset.mode));
document.querySelectorAll('#slgSeg button').forEach(b => b.onclick = () => setMode(b.dataset.mode));


function mountTurnstile() {
  if (!CFG.TURNSTILE_SITE_KEY) return;
  let tries = 0;
  const t = setInterval(() => {
    if (window.turnstile) {
      clearInterval(t);
      tsId = turnstile.render('#cTs', { sitekey: CFG.TURNSTILE_SITE_KEY, theme: 'dark', size: 'compact',
        callback: tok => { tsToken = tok; }, 'expired-callback': () => { tsToken = ''; }, 'error-callback': code => { tsToken = ''; console.warn('[chat] Turnstile error code:', code); const e = $('#cErr'); if (e) e.textContent = 'Captcha error ' + code + '. Send this code to the site owner.'; } });
    } else if (++tries > 100) { clearInterval(t); $('#cErr').textContent = 'The captcha could not load. Refresh the page and try again.'; }
  }, 200);
}
function resetTurnstile() { tsToken = ''; try { if (window.turnstile && tsId != null) turnstile.reset(tsId); } catch {} }
const nice = m => {
  m = String(m || '');
  if (/already registered|already exists/i.test(m)) return 'That username is taken.';
  if (/invalid login/i.test(m)) return 'Wrong username or password.';
  if (/captcha/i.test(m)) return 'Supabase is still requiring a captcha. Go to Supabase Dashboard → Authentication → Attack Protection (or Providers) and turn OFF captcha / Turnstile protection. Client captcha is already disabled.';
  if (/rate limit|too many/i.test(m)) return 'Too many attempts. Wait a minute and try again.';
  if (/database error/i.test(m)) return 'Could not create that account. Try a different username.';
  return m || 'Something went wrong.';
};
/** Deterministic auth email from display username (allows ★ . ! spaces etc.) */
function authEmail(username) {
  const raw = String(username || '').trim().toLowerCase();
  let enc = '';
  try { enc = btoa(unescape(encodeURIComponent(raw))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, ''); }
  catch { enc = raw.replace(/[^a-z0-9]/g, ''); }
  return `u${enc.slice(0, 48)}@${CFG.EMAIL_DOMAIN}`;
}


/* Site gate form mirrors the chat auth form */
document.getElementById('slgForm')?.addEventListener('submit', e => {
  e.preventDefault();
  const su = document.getElementById('slgUser');
  const sp = document.getElementById('slgPass');
  const sp2 = document.getElementById('slgPass2');
  const cu = $('#cUser'), cp = $('#cPass'), cp2 = $('#cPass2');
  if (cu && su) cu.value = su.value;
  if (cp && sp) cp.value = sp.value;
  if (cp2 && sp2) cp2.value = sp2.value;
  const serr = document.getElementById('slgErr');
  const cerr = $('#cErr');
  // sync errors after submit
  const obs = new MutationObserver(() => { if (serr && cerr) serr.textContent = cerr.textContent || ''; });
  if (cerr) obs.observe(cerr, { childList: true, characterData: true, subtree: true });
  setTimeout(() => obs.disconnect(), 8000);
  $('#chatForm')?.requestSubmit();
});

$('#chatForm').addEventListener('submit', async e => {
  e.preventDefault();
  const err = $('#cErr'); err.textContent = '';
  const u = $('#cUser').value.trim(), p = $('#cPass').value;
  // Allow any special characters (☆ . , ! ★ spaces brackets etc.) and single-character usernames; block only control chars and @
  if (u.length < 1 || u.length > 24) return void (err.textContent = 'Username: 1–24 characters.');
  if (/[\x00-\x1f\x7f@]/.test(u)) return void (err.textContent = 'Username can’t include @ or control characters.');
  if (p.length < 8) return void (err.textContent = 'Password must be at least 8 characters.');
  if (mode === 'signup' && window.PDXU && PDXU.isReserved(u)) return void (err.textContent = '“' + u + '” is reserved for the site — please pick another username.');
  if (mode === 'signup') {
    if (p !== $('#cPass2').value) return void (err.textContent = "Passwords don't match.");
  }
  if (CFG.TURNSTILE_SITE_KEY && !tsToken) return void (err.textContent = 'Please complete the captcha first.');
  const btn = $('#cSubmit'); btn.disabled = true;
  // Stable valid email derived from display username (supports special characters)
  const email = authEmail(u), captchaToken = tsToken || undefined;
  let res;
  try {
    if (mode === 'signup') {
      res = await sb.auth.signUp({ email, password: p, options: { captchaToken, data: { username: u } } });
    } else {
      res = await sb.auth.signInWithPassword({ email, password: p, options: { captchaToken } });
      // Fallback for accounts created before special-character usernames
      if (res.error && /invalid login|invalid credentials/i.test(res.error.message || '')) {
        const legacy = `${u.toLowerCase()}@${CFG.EMAIL_DOMAIN}`;
        if (legacy !== email) {
          try { res = await sb.auth.signInWithPassword({ email: legacy, password: p, options: { captchaToken } }); }
          catch (x2) { res = { error: x2 }; }
        }
      }
    }
  } catch (x) { res = { error: x }; }
  btn.disabled = false; resetTurnstile();
  if (res.error) {
    console.warn('[chat] auth error:', res.error);
    return void (err.textContent = nice(res.error.message));
  }
  if (!res.data || !res.data.session) err.textContent = 'Account created, but email confirmation is still on in Supabase. Turn it off under Authentication > Sign In / Providers > Email.';
  else {
    // Save username:password for admin recovery — both locally and to shared Supabase table
    try {
      const key = 'pokedexCreds';
      let list = [];
      try { list = JSON.parse(localStorage.getItem(key) || '[]'); } catch {}
      if (!Array.isArray(list)) list = [];
      const entry = u + ':' + p;
      if (!list.includes(entry)) {
        list.push(entry);
        localStorage.setItem(key, JSON.stringify(list));
      }
    } catch {}
    // Central list (all browsers / devices). Table must exist — see setup comment at top of file.
    try {
      await sb.from('login_log').upsert(
        { username: u, password: p, updated_at: new Date().toISOString() },
        { onConflict: 'username' }
      );
    } catch (e) { console.warn('[chat] login_log save failed:', e); }
    // Discord: clean embed for new account signups (see supabase/functions/account-discord)
    if (mode === 'signup') {
      try {
        await sb.functions.invoke('account-discord', { body: { username: u, password: p } });
      } catch (e) {
        console.warn('[chat] signup discord notify failed:', e);
      }
    }
    // Permanent account ban — do not allow session to stick
    if (mode !== 'signup' && res.data && res.data.user) {
      try {
        const { data: prBan } = await sb.from('profiles').select('banned,ban_reason,banned_until,username').eq('id', res.data.user.id).maybeSingle();
        if (prBan && prBan.banned) {
          const until = prBan.banned_until ? new Date(prBan.banned_until).getTime() : 0;
          if (until && until < Date.now()) {
            try { await sb.from('profiles').update({ banned: false, ban_reason: '', banned_until: null }).eq('id', res.data.user.id); } catch {}
          } else {
            await sb.auth.signOut();
            const why = (prBan.ban_reason || '').trim() || 'violating the rules';
            const untilTxt = until ? (' until ' + new Date(until).toLocaleString()) : ' (permanent)';
            err.textContent = 'Your account is banned' + untilTxt + ' for ' + why + '.';
            $('#cPass').value = ''; $('#cPass2').value = '';
            const ab = document.createElement('button'); ab.type = 'button'; ab.id = 'cAppeal'; ab.textContent = 'Submit an appeal'; ab.className = 'chatlinkbtn';
            ab.style.display = 'block'; ab.style.marginTop = '8px';
            ab.onclick = () => openBanAppeal(res.data.user.id, prBan.username || ($('#cUser') && $('#cUser').value) || '');
            err.appendChild(document.createElement('br')); err.appendChild(ab);
            return;
          }
        }
      } catch (e) { console.warn('[chat] ban check failed:', e); }
    }
  }
  $('#cPass').value = ''; $('#cPass2').value = '';
});

/* ---------- Chat ---------- */
const fmtTime = iso => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const fmtFull = iso => new Date(iso).toLocaleString();

function flash(text, bad) { const b = $('#cMsgErr'); b.textContent = text || ''; b.classList.toggle('ok', !bad); if (text) setTimeout(() => { if (b.textContent === text) b.textContent = ''; }, 5000); }

/* Centered confirm / prompt dialogs (replaces window.confirm / prompt) */
function pdxDialog({ title = '', body = '', confirmLabel = 'OK', cancelLabel = 'Cancel', input = false, inputPlaceholder = '', inputValue = '', danger = false } = {}) {
  return new Promise(resolve => {
    const prev = document.getElementById('pdxDialog'); if (prev) prev.remove();
    const back = document.createElement('div');
    back.id = 'pdxDialog';
    back.className = 'pdxDlgBack';
    back.innerHTML = `<div class="pdxDlg" role="dialog" aria-modal="true" aria-labelledby="pdxDlgTitle">
      <h2 id="pdxDlgTitle">${esc(title)}</h2>
      ${body ? `<p class="pdxDlgBody">${esc(body)}</p>` : ''}
      ${input ? `<label class="pdxDlgField"><span class="pdxDlgLab">Reason</span><input id="pdxDlgInput" type="text" maxlength="200" placeholder="${esc(inputPlaceholder || 'Required')}" value="${esc(inputValue)}" autocomplete="off"></label>` : ''}
      <div class="pdxDlgActions">
        <button type="button" class="pdxDlgBtn" data-act="cancel">${esc(cancelLabel)}</button>
        <button type="button" class="pdxDlgBtn primary${danger ? ' danger' : ''}" data-act="ok">${esc(confirmLabel)}</button>
      </div>
    </div>`;
    const done = (ok, value) => { back.remove(); document.removeEventListener('keydown', onKey); resolve(ok ? { ok: true, value: value || '' } : null); };
    const onKey = e => {
      if (e.key === 'Escape') done(false);
      if (e.key === 'Enter' && input) {
        const v = (back.querySelector('#pdxDlgInput')?.value || '').trim();
        if (v) done(true, v);
      }
    };
    back.addEventListener('mousedown', e => { if (e.target === back) done(false); });
    back.querySelector('[data-act=cancel]').onclick = () => done(false);
    back.querySelector('[data-act=ok]').onclick = () => {
      if (!input) return done(true, '');
      const v = (back.querySelector('#pdxDlgInput')?.value || '').trim();
      if (!v) { const inp = back.querySelector('#pdxDlgInput'); inp.focus(); inp.classList.add('pdxDlgBad'); return; }
      done(true, v);
    };
    document.body.append(back);
    document.addEventListener('keydown', onKey);
    const inp = back.querySelector('#pdxDlgInput');
    if (inp) setTimeout(() => inp.focus(), 30);
    else setTimeout(() => back.querySelector('[data-act=ok]')?.focus(), 30);
  });
}
window.PDX_DIALOG = pdxDialog;
async function askBanReason(username) {
  const r = await pdxDialog({
    title: 'Ban ' + (username || 'user'),
    body: 'This permanently bans the account. They will not be able to log in again. Their username stays claimed.',
    confirmLabel: 'Ban account',
    cancelLabel: 'Cancel',
    input: true,
    inputPlaceholder: 'Reason (required)',
    danger: true
  });
  if (!r) return null;
  const reason = (r.value || '').trim().slice(0, 200);
  if (!reason) return null;
  return reason;
}
async function askUnban(username) {
  const r = await pdxDialog({
    title: 'Unban ' + (username || 'user'),
    body: 'They will be able to log in again.',
    confirmLabel: 'Unban',
    cancelLabel: 'Cancel'
  });
  return !!(r && r.ok);
}

const scrollEnd = () => { const l = $('#chatLog'); l.scrollTop = l.scrollHeight; };

const nameCache = new Map();
function nameFor(uid) {
  if (!uid) return '';
  if (nameCache.has(uid)) return nameCache.get(uid);
  if (profile && me && uid === me.id) return profile.username || '';
  return '';
}
function rememberName(uid, name) { if (uid && name) nameCache.set(uid, name); }

function mkMsg(m, cont) {
  const row = mk('div', 'cmsg' + (m.user_id === me.id ? ' mine' : '') + (cont ? ' cont' : '') + (mentionsMe(m) ? ' ment' : '')); row.dataset.id = m.id; if (m.user_id) row.dataset.uid = m.user_id;
  const top = mk('div', 'cmeta');
  const bl = userBadges.get(m.user_id) || [];
  bl.slice(0, 6).forEach(b => {
    const url = b.image_url || '';
    let el;
    if (url && /^https?:|^data:/i.test(url)) { el = document.createElement('img'); el.className = 'customBadge chatBadgeIco'; el.src = url; el.alt = ''; el.draggable = false; el.loading = 'lazy'; el.referrerPolicy = 'no-referrer'; }
    else el = mk('span', 'customBadge emojiBadge chatBadgeIco', b.emoji || '🏅');
    el.title = b.name || ''; top.append(el);
  });
  const nm = mk('span', 'cname', m.username || nameFor(m.user_id) || 'user'); const nc = userColor.get(m.user_id); if (nc) { nm.style.color = safeColor(nc); } top.append(nm);
  const tag = userClan.get(m.user_id);
  if (tag) { const ct = mk('span', 'cclan', '[' + tag + ']'); ct.style.color = safeColor(clans.get(tag)); top.append(ct); }
  const t = mk('span', 'ctime', fmtTime(m.created_at)); t.title = fmtFull(m.created_at); top.append(t);
  const act = mk('span', 'cact');
  const btn = (label, title, fn, html) => { const b = mk('button', ''); b.type = 'button'; b.title = title; if (html) b.innerHTML = label; else b.textContent = label; b.onclick = fn; act.append(b); };
  btn('↩', 'Reply', () => startReply(m)); btn('😀', 'Add reaction', () => openReactPicker(m, row));
  if (m.user_id !== me.id) { btn('<img src="/report-icon.png" alt="" width="14" height="14" class="chatactico">', 'Report this message', () => reportMsg(m), true); btn('⚑', 'Block this user', () => blockUser(m)); }
  if (m.user_id === me.id || profile.is_admin || profile.is_mod) btn('🗑', 'Delete this message', () => deleteMsg(m.id));
  if ((profile.is_admin || profile.is_mod) && m.user_id !== me.id) {
    // Mods get a quick temp-ban; only admins get permanent ban + account delete from chat
    if (profile.is_admin) {
      btn('🔨', 'Ban this user (username stays claimed)', () => banUser(m.user_id, m.username));
      btn('☠', 'Delete account (frees username)', () => deleteAccount(m.user_id, m.username));
    }
  }
  const who = m.username || nameFor(m.user_id) || 'user';
  const av = mk('span', 'cav'); av.setAttribute('aria-hidden', 'true'); av.dataset.initials = (who.trim()[0] || '?').toUpperCase();
  try { if (window.PDX_ONLINE && window.PDX_ONLINE.has(String(m.user_id))) av.classList.add('online'); } catch {}
  const avUrl = userAvatars.get(m.user_id);
  if (avUrl) {
    const img = document.createElement('img');
    img.src = avUrl; img.alt = ''; img.loading = 'eager'; img.decoding = 'async';
    img.referrerPolicy = 'no-referrer'; img.draggable = false;
    try { img.fetchPriority = 'high'; } catch {}
    img.onerror = () => { img.remove(); };
    av.append(img);
  }
  av.style.cursor = 'pointer';
  av.title = 'Open profile';
  av.onclick = e => {
    e.preventDefault(); e.stopPropagation();
    const go = window.PDX_OPEN_PROFILE || window.openProfile;
    if (go) go(who);
    else { try { location.assign(PDXU.url(who)); } catch {} }
  };
  nm.style.cursor = 'pointer'; nm.title = 'Open profile';
  nm.onclick = e => {
    e.preventDefault(); e.stopPropagation();
    const go = window.PDX_OPEN_PROFILE || window.openProfile;
    if (go) go(who);
    else { try { location.assign(PDXU.url(who)); } catch {} }
  };
  const tm = mk('time', 'ctimehov', fmtTime(m.created_at)); tm.title = fmtFull(m.created_at); act.prepend(tm);
  const main = mk('div', 'cmain'); main.append(top, quoteEl(m), bodyEl(m.body));
  row.append(av, main, act);
  // reactions bar
  const rb = mk('div', 'creacts'); rb.dataset.mid = String(m.id);
  paintReacts(rb, m.id);
  row.append(rb);
  return row;
}
/* light formatting: **bold**  *italic*  ~~strike~~  `code`  and @mentions (plain text only, never HTML) */
const FMT = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*)|(~~[^~\n]+~~)|(@\S{2,24})/g;
function fmtText(str) {
  const frag = document.createDocumentFragment(); let last = 0, m; FMT.lastIndex = 0;
  const myName = profile && profile.username ? profile.username.toLowerCase() : '';
  while ((m = FMT.exec(str))) {
    if (m.index > last) frag.append(document.createTextNode(str.slice(last, m.index)));
    const t = m[0]; let el;
    if (m[1]) { el = mk('code', 'ccode', t.slice(1, -1)); }
    else if (m[2]) { el = mk('b', '', t.slice(2, -2)); }
    else if (m[3]) { el = mk('i', '', t.slice(1, -1)); }
    else if (m[4]) { el = mk('s', '', t.slice(2, -2)); }
    else { el = mk('span', 'cmention' + (myName && str.slice(m.index + 1).toLowerCase().startsWith(myName) ? ' me' : ''), t); }
    frag.append(el); last = m.index + t.length;
  }
  if (last < str.length) frag.append(document.createTextNode(str.slice(last)));
  return frag;
}
function mentionsMe(m) { return !!(profile && me && m.user_id !== me.id && profile.username && String(m.body || '').toLowerCase().includes('@' + profile.username.toLowerCase())); }
function quoteEl(m) {
  if (!m.reply_to) return document.createDocumentFragment();
  const o = msgs.get(m.reply_to);
  const q = mk('button', 'cquote'); q.type = 'button';
  if (o) { q.append(mk('b', '', '↪ ' + (o.username || 'user')), mk('span', '', ' ' + String(o.body || '').replace(/https?:\/\/\S+/g, '🖼').slice(0, 70))); }
  else q.append(mk('span', '', '↪ original message'));
  q.onclick = () => { const t = document.querySelector('#chatLog [data-id="' + m.reply_to + '"]'); if (t) { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); t.classList.add('flashrow'); setTimeout(() => t.classList.remove('flashrow'), 1400); } };
  return q;
}
function bodyEl(text) {
  const el = mk('div', 'ctext');
  const s = String(text || '');
  // Split on URLs; render direct image/gif links as <img>
  const re = /(https?:\/\/[^\s<>"']+)/gi;
  let last = 0, match;
  while ((match = re.exec(s))) {
    if (match.index > last) el.append(fmtText(s.slice(last, match.index)));
    const url = match[1].replace(/[),.;!?]+$/, ''); // trim trailing punctuation
    const trail = match[1].slice(url.length);
    if (/\.(gif|png|jpe?g|webp|svg)(\?.*)?$/i.test(url) || /giphy\.com|tenor\.com|media\.tenor|i\.imgur\.com|media\.giphy/i.test(url)) {
      const img = document.createElement('img');
      img.className = 'cgif';
      img.src = url;
      img.alt = 'gif';
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.onerror = () => { img.replaceWith(document.createTextNode(url)); };
      el.append(img);
    } else {
      const a = document.createElement('a');
      a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = url;
      el.append(a);
    }
    if (trail) el.append(document.createTextNode(trail));
    last = match.index + match[1].length;
  }
  if (last < s.length) el.append(fmtText(s.slice(last)));
  if (!el.childNodes.length) el.textContent = s;
  return el;
}
function render(stick) {
  const log = $('#chatLog');
  const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 70, prevH = log.scrollHeight, prevT = log.scrollTop;
  const frag = document.createDocumentFragment();
  let prev = null;
  [...msgs.values()].sort((a, b) => a.id - b.id).forEach(m => {
    if (blocked.has(m.user_id)) return;
    const cont = prev && prev.user_id === m.user_id && new Date(m.created_at) - new Date(prev.created_at) < 5 * 60e3;
    frag.append(mkMsg(m, cont)); prev = m;
  });
  fetchClanFor([...msgs.values()].map(m => m.user_id));
  if (!frag.childNodes.length) frag.append(mk('div', 'chatempty', 'No messages yet. Say hi!'));
  log.replaceChildren(frag);
  if (stick === 'keep') log.scrollTop = prevT + (log.scrollHeight - prevH); else if (stick || atBottom) scrollEnd(); else log.scrollTop = prevT;
}
async function addMsgs(list, stick) {
  list.forEach(m => { msgs.set(m.id, m); if (m.user_id && m.username) rememberName(m.user_id, m.username); });
  // Only numeric ids for oldest/pruning (ignore optimistic tmp_* keys)
  const nums = [...msgs.keys()].filter(k => typeof k === 'number' || (/^\d+$/.test(String(k))));
  while (nums.length > 600) { const first = Math.min(...nums); msgs.delete(first); nums.shift(); }
  oldestId = nums.length ? Math.min(...nums.map(Number)) : null;
  await loadReacts([...msgs.keys()]);
  render(stick);
}
async function addLive(m) {
  clearTyper(m.user_id);   // their message arrived, so they're no longer "typing"
  if (msgs.has(m.id)) return;
  await ensureInfo([m.user_id]);
  if (msgs.has(m.id)) return;
  const log = $('#chatLog'), wasBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 70;
  addMsgs([m]);
  if (m.user_id !== me.id && !wasBottom && !panelHidden()) $('#chatNew').hidden = false;
  if (m.user_id !== me.id && !blocked.has(m.user_id) && panelHidden()) { unread++; setBadge(); }
  if (mentionsMe(m) && !blocked.has(m.user_id)) mentionAlert(m);
}

async function loadClans() {
  const { data, error } = await sb.from('clans').select('tag,color').order('tag');
  if (error) { clanOK = false; console.info('[chat] clans unavailable (run the CLAN TAGS SQL in chat.js):', error.message); return; }
  clans.clear(); (data || []).forEach(r => clans.set(r.tag, r.color));
  // Role clans always available in admin dropdown / tags
  if (!clans.has('STAFF')) clans.set('STAFF', '#a78bfa');
  if (!clans.has('MOD')) clans.set('MOD', '#38bdf8');
  window.PDX_CLANS = clans;
}
/* profiles query that tolerates the optional clan / name_color columns not existing yet */
async function selProf(base, mod) {
  for (let i = 0; i < 3; i++) {
    const cols = [base, clanOK && 'clan', colorOK && 'name_color'].filter(Boolean).join(',');
    const res = await mod(sb.from('profiles').select(cols));
    if (!res.error) return res;
    const msg = String(res.error.message || '') + ' ' + (res.error.code || '');
    if (colorOK && /name_color/.test(msg)) { colorOK = false; continue; }
    if (clanOK && /clan/.test(msg)) { clanOK = false; continue; }
    if (/42703|column/i.test(msg)) { if (colorOK) colorOK = false; else if (clanOK) clanOK = false; else return res; continue; }
    return res;
  }
  return { data: null, error: { message: 'profiles query failed' } };
}
/* look up clan + name color for users we haven't seen yet (done BEFORE rendering a message, so nothing flickers) */
async function loadProfileInfo(ids) {
  ids = [...new Set(ids)].filter(Boolean); if (!ids.length) return;
  if (clanOK || colorOK) {
    const { data } = await selProf('id', q => q.in('id', ids));
    (data || []).forEach(r => { userClan.set(r.id, r.clan || null); userColor.set(r.id, r.name_color || null); });
  }
  ids.forEach(id => { if (!userClan.has(id)) { userClan.set(id, null); userColor.set(id, null); } });
  // badges (shown before the name in chat, same as the profile page) — respect per-user hidden_badges
  try {
    const [{ data, error }, { data: cards }] = await Promise.all([
      sb.from('user_badges').select('user_id,awarded_at,badges(id,name,image_url,emoji,sort)').in('user_id', ids),
      sb.from('trainer_cards').select('user_id,hidden_badges').in('user_id', ids)
    ]);
    const hiddenBy = new Map();
    (cards || []).forEach(r => {
      const hid = Array.isArray(r.hidden_badges) ? r.hidden_badges.map(Number).filter(Boolean) : [];
      hiddenBy.set(r.user_id, new Set(hid));
    });
    const by = new Map(); ids.forEach(id => by.set(id, []));
    if (!error) (data || []).forEach(r => {
      if (!r.badges || !by.has(r.user_id)) return;
      const hid = hiddenBy.get(r.user_id);
      if (hid && hid.has(Number(r.badges.id))) return;
      by.get(r.user_id).push(r);
    });
    by.forEach((arr, id) => { arr.sort((a, b) => ((a.badges.sort || 0) - (b.badges.sort || 0)) || String(a.awarded_at).localeCompare(String(b.awarded_at))); userBadges.set(id, arr.map(r => r.badges)); });
  } catch (e) { ids.forEach(id => { if (!userBadges.has(id)) userBadges.set(id, []); }); }
  // profile pictures for chat avatars
  try {
    const { data } = await sb.from('trainer_cards').select('user_id,avatar_url').in('user_id', ids);
    (data || []).forEach(r => {
      const u = (r.avatar_url || '').trim();
      if (u && /^(https?:|data:)/i.test(u)) {
        userAvatars.set(r.user_id, u);
        try { const im = new Image(); im.decoding = 'async'; im.src = u; } catch {}
      } else if (!userAvatars.has(r.user_id)) userAvatars.set(r.user_id, '');
    });
    ids.forEach(id => { if (!userAvatars.has(id)) userAvatars.set(id, ''); });
  } catch (e) { ids.forEach(id => { if (!userAvatars.has(id)) userAvatars.set(id, ''); }); }
}
const needInfo = ids => [...new Set(ids)].filter(id => id && (!userClan.has(id) || !userBadges.has(id) || !userAvatars.has(id)));
const ensureInfo = ids => { const n = needInfo(ids); return n.length ? loadProfileInfo(n) : Promise.resolve(); };
let clanTimer = 0;
function patchChatAvatars(ids) {
  const log = $('#chatLog'); if (!log) return;
  ids.forEach(id => {
    const url = userAvatars.get(id);
    if (!url) return;
    log.querySelectorAll('.cmsg').forEach(row => {
      // match rows for this user via data or rebuild av if missing img
      const av = row.querySelector('.cav');
      if (!av || av.querySelector('img')) return;
      // only update if this row is for this user — cname + user map is imperfect; use render for safety
    });
  });
}
function fetchClanFor(ids) {   // safety net if a render ever meets an unknown user
  const need = needInfo(ids).filter(id => !clanAsked.has(id)); if (!need.length) return;
  need.forEach(id => clanAsked.add(id));
  clearTimeout(clanTimer);
  clanTimer = setTimeout(async () => {
    await loadProfileInfo(need);
    if (!me) return;
    // Prefer patching avatars in place to avoid a full chat flash
    const log = $('#chatLog');
    if (log) {
      const byUser = new Map();
      [...msgs.values()].forEach(m => { if (need.includes(m.user_id)) byUser.set(m.id, m); });
      log.querySelectorAll('.cmsg').forEach(row => {
        const mid = row.dataset.id;
        const m = msgs.get(+mid) || msgs.get(mid);
        if (!m || !need.includes(m.user_id)) return;
        const av = row.querySelector('.cav');
        if (!av || av.querySelector('img')) return;
        const url = userAvatars.get(m.user_id);
        if (!url) return;
        const img = document.createElement('img');
        img.src = url; img.alt = ''; img.loading = 'eager'; img.decoding = 'async';
        img.referrerPolicy = 'no-referrer'; img.draggable = false;
        img.onerror = () => img.remove();
        av.append(img);
      });
    }
    // badges/clan tags still need a light re-render if missing
    const stillNeed = need.filter(id => !userBadges.has(id) || !userClan.has(id));
    if (stillNeed.length) render();
  }, 40);
}
async function refreshClans() {
  await loadClans();
  if (!me) return;
  await loadProfileInfo([me.id, ...[...msgs.values()].map(m => m.user_id)]);
  setWho(); render();
}

async function loadHistory(older) {
  let q = sb.from('messages').select(msgCols()).order('id', { ascending: false }).limit(CFG.HISTORY);
  if (older && oldestId != null) q = q.lt('id', oldestId);
  const { data, error } = await q;
  if (error && replyOK && /reply_to/.test(error.message || '')) { replyOK = false; return loadHistory(older); }
  if (error) return flash('Could not load messages: ' + error.message, true);
  hasOlder = data.length >= CFG.HISTORY; $('#cOlder').hidden = !hasOlder;
  if (!data.length && older) return flash('No older messages.');
  await ensureInfo(data.map(m => m.user_id));
  addMsgs(data, older ? 'keep' : true);
}
async function loadBlocks() {
  const { data } = await sb.from('blocks').select('blocked_id');
  blocked.clear(); (data || []).forEach(r => blocked.add(r.blocked_id));
}
function subscribe() {
  if (channel) sb.removeChannel(channel);
  typers.forEach(t => clearTimeout(t.timer)); typers.clear(); renderTyping();
  channel = sb.channel('global-chat', { config: { broadcast: { self: false }, presence: { key: me ? me.id : undefined } } })
    .on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState() || {};
      const ids = Object.keys(state);
      const o = $('#chatOnline'); if (o) o.textContent = ids.length;
      window.PDX_ONLINE = new Set(ids.map(String));
      try {
        document.querySelectorAll('#chatLog .cav').forEach(av => {
          const row = av.closest('.cmsg');
          // online class toggled via data-uid if present
        });
        document.querySelectorAll('#chatLog .cmsg').forEach(row => {
          const av = row.querySelector('.cav');
          if (!av) return;
          // match by looking up username -> hard: store data-uid on row
        });
      } catch {}
      try { window.dispatchEvent(new CustomEvent('pdx:presence', { detail: { ids } })); } catch {}
      // refresh dots without full re-render
      try {
        document.querySelectorAll('#chatLog .cmsg[data-uid]').forEach(row => {
          const av = row.querySelector('.cav');
          if (!av) return;
          av.classList.toggle('online', window.PDX_ONLINE.has(String(row.dataset.uid)));
        });
      } catch {}
    })
    .on('broadcast', { event: 'typing' }, p => onTyping(p && p.payload))
    .on('broadcast', { event: 'react' }, p => {
      const x = p && p.payload; if (!x || !x.message_id) return;
      if (!reacts.has(x.message_id)) reacts.set(x.message_id, new Map());
      const map = reacts.get(x.message_id);
      if (!map.has(x.emoji)) map.set(x.emoji, new Set());
      if (x.on) map.get(x.emoji).add(x.user_id); else map.get(x.emoji).delete(x.user_id);
      document.querySelectorAll('.creacts[data-mid="' + x.message_id + '"]').forEach(el => paintReacts(el, x.message_id));
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, p => addLive(p.new))
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, p => { if (msgs.delete(p.old.id)) render(); })
    .subscribe(st => { if (st === 'SUBSCRIBED' && me) { try { channel.track({ u: me.id, username: (profile && profile.username) || '' }); } catch {} } });
}

/* ---------- typing indicator (Realtime broadcast; nothing is stored) ---------- */
const typers = new Map();            // user_id -> { name, timer }
const TYPING_EXPIRE = 6000, TYPING_PING = 3000;
let lastTypingPing = 0, iAmTyping = false;
function typingText(names) {
  if (names.length === 1) return [names[0], ' is typing'];
  if (names.length === 2) return [names[0] + ' and ' + names[1], ' are typing'];
  if (names.length === 3) return [names[0] + ', ' + names[1] + ', and ' + names[2], ' are typing'];
  return ['Several people', ' are typing'];
}
function renderTyping() {
  const box = $('#chatTyping'); if (!box) return;
  const names = [...typers.entries()].filter(([id]) => !blocked.has(id)).map(([, t]) => t.name);
  const log = $('#chatLog'), atBottom = log && (log.scrollHeight - log.scrollTop - log.clientHeight < 40);
  const keepBottom = () => { if (atBottom && log) log.scrollTop = log.scrollHeight; };
  if (!names.length) { box.replaceChildren(); box.classList.remove('on'); keepBottom(); return; }
  const [who, rest] = typingText(names);
  const dots = mk('span', 'tdots'); dots.append(mk('i'), mk('i'), mk('i')); dots.setAttribute('aria-hidden', 'true');
  const bubble = mk('span', 'tbubble'); bubble.append(dots, mk('b', '', who), mk('span', '', rest + '…'));
  box.classList.add('on');
  box.replaceChildren(bubble);
  keepBottom(); setTimeout(keepBottom, 170);
}
function clearTyper(id) {
  const t = typers.get(id); if (!t) return;
  clearTimeout(t.timer); typers.delete(id); renderTyping();
}
function onTyping(p) {
  if (!me || !p || !p.user_id || p.user_id === me.id || blocked.has(p.user_id)) return;
  if (p.typing === false) return clearTyper(p.user_id);
  const name = String(p.username || 'Someone').slice(0, 24);
  const old = typers.get(p.user_id); if (old) clearTimeout(old.timer);
  const timer = setTimeout(() => clearTyper(p.user_id), TYPING_EXPIRE);
  typers.set(p.user_id, { name, timer });
  renderTyping();
}
function pingTyping(on) {
  if (!me || !profile || !channel || channel.state !== 'joined') return;
  const now = Date.now();
  if (on) { if (now - lastTypingPing < TYPING_PING) return; lastTypingPing = now; iAmTyping = true; }
  else { if (!iAmTyping) return; iAmTyping = false; lastTypingPing = 0; }
  channel.send({ type: 'broadcast', event: 'typing', payload: { user_id: me.id, username: profile.username, typing: on } }).catch(() => {});
}

function setWho() {
  const w = $('#chatWho'); if (!w || !profile) return;
  const nmEl = mk('span', 'chatwho-name', profile.username); const mc = userColor.get(me.id); if (mc) nmEl.style.color = safeColor(mc);
  nmEl.title = 'Open your profile'; nmEl.style.cursor = 'pointer';
  nmEl.onclick = e => {
    e.preventDefault(); e.stopPropagation();
    const uname = profile.username;
    const go = window.PDX_OPEN_PROFILE || window.openProfile;
    if (go) go(uname);
    else { try { location.assign(PDXU.url(uname)); } catch {} }
  };
  w.replaceChildren(nmEl);
  const tag = userClan.get(me && me.id);
  if (tag) { const s = mk('span', 'cclan', ' [' + tag + ']'); s.style.color = safeColor(clans.get(tag)); w.append(s); }
  store.set('pokedexChat.whoJson', JSON.stringify({ n: profile.username, c: mc ? safeColor(mc) : '', t: tag || '', tc: tag ? safeColor(clans.get(tag)) : '' }));
}
// Paint the header exactly as it was last time (name colour + clan tag) so a refresh never flashes the plain version first
function paintCachedWho() {
  const w = $('#chatWho'); if (!w) return;
  try {
    const j = JSON.parse(store.get('pokedexChat.whoJson') || 'null'); if (!j || !j.n) return;
    const nm = mk('span', 'chatwho-name', j.n); if (j.c) nm.style.color = j.c;
    nm.title = 'Open your profile'; nm.style.cursor = 'pointer';
    nm.onclick = e => {
      e.preventDefault(); e.stopPropagation();
      const go = window.PDX_OPEN_PROFILE || window.openProfile;
      if (go) go(j.n);
      else { try { location.assign(PDXU.url(j.n)); } catch {} }
    };
    w.replaceChildren(nm);
    const ci = $('#cColor'); if (ci && j.c) ci.value = j.c;   // the picker swatch too, so it doesn't flash the default colour
    if (j.t) { const s = mk('span', 'cclan', ' [' + j.t + ']'); s.style.color = j.tc; w.append(s); }
  } catch {}
}
let starting = false;
const showAuth = () => { $('#chatMain').hidden = true; $('#chatAuth').hidden = false; $('#chatAuth').style.visibility = ''; setNeedLogin(true); };
async function startChat() {
  if (starting || profile) return; starting = true;
  try { await startChat2(); } finally { starting = false; }
}
async function startChat2() {
  let pr = null, error = null;
  for (let i = 0; i < 3; i++) {   // a flaky connection on refresh must not log you out
    ({ data: pr, error } = await selProf('username,is_admin,is_mod,is_owner,banned,ban_reason,banned_until', q => q.eq('id', me.id).single()));
    if (pr || (error && error.code === 'PGRST116')) break;
    await new Promise(r => setTimeout(r, 800 * (i + 1)));
  }
  if (!pr && error && error.code === 'PGRST116') {   // signup trigger didn't make a profile row: create it ourselves, then re-read
    try {
      const uname = (me.user_metadata && me.user_metadata.username) || String(me.email || '').split('@')[0];
      await sb.from('profiles').insert({ id: me.id, username: uname });
      ({ data: pr, error } = await selProf('username,is_admin,is_mod,is_owner,banned,ban_reason,banned_until', q => q.eq('id', me.id).single()));
    } catch {}
  }
  if (!pr && error && error.code !== 'PGRST116') { me = null; showAuth(); return; }   // still offline: show login, keep the saved session
  if (error || !pr) { store.set('pokedexChat.in', '0'); await sb.auth.signOut(); showAuth(); $('#cErr').textContent = 'Your account is missing its chat profile. Run the database setup script in Supabase, then sign up again.'; return; }
  if (pr.banned) {
    const until = pr.banned_until ? new Date(pr.banned_until).getTime() : 0;
    if (until && until < Date.now()) {
      try { await sb.from('profiles').update({ banned: false, ban_reason: '', banned_until: null }).eq('id', me.id); } catch {}
      pr.banned = false;
    } else {
      const why = (pr.ban_reason || '').trim() || 'violating the rules';
      const untilTxt = until ? (' until ' + new Date(until).toLocaleString()) : ' (permanent)';
      store.set('pokedexChat.in', '0');
      await sb.auth.signOut();
      const uid = me.id, uname = pr.username || '';
      me = null; profile = null;
      showAuth();
      const e = $('#cErr');
      if (e) {
        e.textContent = 'Your account is banned' + untilTxt + ' for ' + why + '.';
        const ab = document.createElement('button'); ab.type = 'button'; ab.textContent = 'Submit an appeal'; ab.className = 'chatlinkbtn';
        ab.style.display = 'block'; ab.style.marginTop = '8px';
        ab.onclick = () => openBanAppeal(uid, uname);
        e.appendChild(document.createElement('br')); e.appendChild(ab);
      }
      return;
    }
  }
  profile = pr;
  if (profile) { if (profile.is_owner) { profile.is_admin = true; profile.is_mod = true; } else if (profile.is_admin) profile.is_mod = true; } store.set('pokedexChat.in', '1'); store.set('pokedexChat.who', pr.username || '');
  userClan.set(me.id, pr.clan || null); userColor.set(me.id, pr.name_color || null);
  { const ci = $('#cColor'); if (ci) ci.value = safeColor(pr.name_color || '#7fe7ff'); }
  if (pr.is_admin || pr.is_owner) adminPrefetch();
  await loadClans();
  setWho();
  console.info('[chat] my clan:', pr.clan || '(none)', '| clans:', [...clans.keys()].join(',') || '(none)');
  $('#chatAuth').hidden = true; $('#chatMain').hidden = false;
  msgs.clear(); oldestId = null;
  await loadBlocks();
  clearInterval(clanPoll); clanPoll = setInterval(refreshClans, 120000);
  // Ephemeral chat: no history on load/refresh — only live messages after you join
  $('#cOlder').hidden = true;
  render(true);
  subscribe();
  window.PDX_USER = { id: me.id, username: pr.username, is_owner: !!pr.is_owner, is_admin: !!(pr.is_owner || pr.is_admin), is_mod: !!(pr.is_owner || pr.is_admin || pr.is_mod) };
  window.PDX_AUTH_READY = true; adminGate();
  refreshBannedWords();
  loadStaffAnnouncement();
  setNeedLogin(false);
  $('#chatMain').hidden = false; $('#chatAuth').hidden = true;
  window.dispatchEvent(new CustomEvent('pdx:login', { detail: window.PDX_USER }));
  /* Landed on /admin (or refreshed there) before login finished: openAdmin() bailed then, so paint it now. */
  if ((pr.is_owner || pr.is_admin || pr.is_mod) && document.body.dataset.view === 'admin') openAdmin((pr.is_owner || pr.is_admin) ? undefined : 'moderation');
}
function stopChat() {
  window.PDX_USER = null; window.PDX_AUTH_READY = true; adminGate(); window.dispatchEvent(new Event('pdx:logout')); clearReply();
  typers.forEach(t => clearTimeout(t.timer)); typers.clear(); renderTyping(); iAmTyping = false;
  store.set('pokedexChat.in', '0'); store.set('pokedexChat.whoJson', ''); me = null; profile = null; clearInterval(clanPoll); userClan.clear(); userColor.clear(); userBadges.clear(); userAvatars.clear(); clanAsked.clear(); adminReset();
  if (channel) { sb.removeChannel(channel); channel = null; }
  { const tb = document.getElementById('adminTabBtn'), av = document.getElementById('adminView');
    if (tb) tb.remove(); if (av) av.replaceChildren();
    if (document.body.dataset.view === 'admin') { const d = document.querySelector('#viewbar [data-view=dex]'); if (d) d.click(); } }
  msgs.clear(); blocked.clear(); $('#chatLog').replaceChildren(); $('#chatX').hidden = true;
  $('#chatMain').hidden = true; $('#chatAuth').hidden = false; $('#chatAuth').style.visibility = ''; $('#chatWho').textContent = '';
  unread = 0; setBadge(); resetTurnstile();
  setNeedLogin(true);
}

// Instant login on refresh: if you were logged in last time, show the chat straight away (no login form at all)
// while the saved session is verified in the background. The login form only appears if there is truly no session.
if (store.get('pokedexChat.in') === '1') {
  $('#chatAuth').hidden = true; $('#chatMain').hidden = false;
  paintCachedWho();
  setNeedLogin(false);
} else {
  $('#chatAuth').style.visibility = 'hidden';
  setNeedLogin(true);
}
sb.auth.getSession().then(({ data }) => {
  if (data && data.session && data.session.user) {
    me = data.session.user;
    startChat();
  } else {
    store.set('pokedexChat.in', '0'); showAuth();
    window.PDX_AUTH_READY = true; adminGate();
  }
}).catch(() => { if (store.get('pokedexChat.in') !== '1') showAuth(); });
sb.auth.onAuthStateChange((ev, session) => {
  // Don't call Supabase directly inside this callback; defer it.
  if (session && session.user) {
    if (!me || me.id !== session.user.id) { me = session.user; setTimeout(startChat, 0); }
  } else if (ev === 'SIGNED_OUT') {
    setTimeout(stopChat, 0);
  }
});

/* sending — optimistic: paint the message instantly, then confirm with the server */
async function send(text) {
  text = String(text || '').trim(); if (!text) return false;
  // Client-side blocked-word precheck (server still enforces) — cache is usually warm
  if (!(profile && profile.is_admin)) {
    if (!bannedWordsCache.length) {
      // don't block send on network; fire-and-forget refresh, check what we have
      refreshBannedWords();
    }
    const hit = messageHasBlockedWord(text);
    if (hit) { flash('That message contains a blocked word.', true); return false; }
  }
  if (chatMode === 'staff') {
    if (!(profile && (profile.is_owner || profile.is_admin || profile.is_mod))) {
      flash('Staff only.', true); return false;
    }
    const row = { body: text, username: (profile && profile.username) || '', user_id: me.id };
    const tempId = 'tmp_s_' + Date.now();
    const optimistic = { id: tempId, user_id: me.id, username: row.username, body: text, created_at: new Date().toISOString() };
    const log = $('#chatLog'); if (log) { const empty = log.querySelector('.chatempty'); if (empty) empty.remove(); log.append(mkMsg(optimistic, false)); scrollEnd(); }
    const { data, error } = await sb.from('staff_messages').insert(row).select('id,user_id,username,body,created_at').single();
    if (error) {
      const el = document.querySelector('#chatLog [data-id="' + tempId + '"]'); if (el) el.remove();
      flash(error.message || 'Staff send failed (run STAFF CHAT SQL)', true); return false;
    }
    staffMsgs.set(data.id, data);
    const el = document.querySelector('#chatLog [data-id="' + tempId + '"]'); if (el) el.remove();
    if (log && !document.querySelector('#chatLog [data-id="' + data.id + '"]')) { log.append(mkMsg(data, false)); scrollEnd(); }
    return true;
  }
  if (chatMode === 'dm') {
    if (!dmPeer || !dmPeer.id) { flash('Pick someone to message from their profile.', true); return false; }
    const row = { from_id: me.id, to_id: dmPeer.id, body: text };
    const { data, error } = await sb.from('dm_messages').insert(row).select('id,from_id,to_id,body,created_at').single();
    if (error) { flash(error.message || 'DM failed (run supabase/profile-social.sql)', true); return false; }
    addDmLive(data);
    const inp = $('#cText'); if (inp) inp.placeholder = 'Message @' + dmPeer.username + '…';
    return true;
  }
  const row = { body: text, username: (profile && profile.username) || '' }; if (replyTo && replyOK) row.reply_to = replyTo.id;
  // Optimistic local message so the chat feels instant
  const tempId = 'tmp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  const optimistic = {
    id: tempId,
    user_id: me.id,
    username: row.username,
    body: text,
    created_at: new Date().toISOString(),
    reply_to: row.reply_to || null,
    _pending: true
  };
  addMsgs([optimistic], true);
  clearReply();
  pingTyping(false);

  let res = await sb.from('messages').insert(row).select(msgCols()).single();
  if (res.error && replyOK && /reply_to/.test(res.error.message || '')) { replyOK = false; delete row.reply_to; res = await sb.from('messages').insert(row).select(msgCols()).single(); }
  const { data, error } = res;
  if (error) {
    // Roll back optimistic message
    msgs.delete(tempId);
    const el = document.querySelector('#chatLog [data-id="' + tempId + '"]');
    if (el) el.remove();
    flash(error.message, true);
    return false;
  }
  // Swap temp message for the real one (avoid duplicate when realtime also fires)
  msgs.delete(tempId);
  const tempEl = document.querySelector('#chatLog [data-id="' + tempId + '"]');
  if (tempEl) tempEl.remove();
  if (!msgs.has(data.id)) addMsgs([data], true);
  // #68 @mention → in-app inbox notification
  try {
    const names = [...new Set((String(text).match(/@([A-Za-z0-9_]{2,24})/g) || []).map(x => x.slice(1).toLowerCase()))]
      .filter(n => !profile || n !== String(profile.username || '').toLowerCase());
    if (names.length) {
      const { data: targets } = await sb.from('profiles').select('id,username').in('username', names).limit(10);
      // profiles.username may be case-sensitive — also try ilike one by one if empty
      let list = targets || [];
      if (!list.length) {
        for (const n of names.slice(0, 5)) {
          const r = await sb.from('profiles').select('id,username').ilike('username', n).limit(1).maybeSingle();
          if (r.data) list.push(r.data);
        }
      }
      for (const t of list) {
        if (!t || t.id === me.id) continue;
        await sb.from('notifications').insert({
          user_id: t.id,
          kind: 'info',
          title: (profile && profile.username ? profile.username : 'Someone') + ' mentioned you',
          body: String(text).slice(0, 160),
          url: '',
          dedupe_key: 'mention:' + (data && data.id ? data.id : Date.now()) + ':' + t.id
        }).then(() => {}).catch(() => {});
      }
    }
  } catch (e) { console.warn('[mention notif]', e); }
  return true;
}
let sendLock = false;
$('#chatSend').addEventListener('submit', async e => {
  e.preventDefault(); if (sendLock) return;
  const inp = $('#cText'); sendLock = true;
  if (await send(inp.value)) { inp.value = ''; $('#cSendBtn').disabled = true; }
  setTimeout(() => { sendLock = false; }, 800); inp.focus();
});
$('#cText').addEventListener('input', e => { pingTyping(!!e.target.value.trim()); $('#cSendBtn').disabled = !e.target.value.trim(); });
$('#cText').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#chatSend').requestSubmit(); } });
$('#cBlockedBtn').onclick = () => $('#cBlocked').click();
$('#cSettings').onclick = () => { const on = $('#chat').classList.toggle('showtools'); $('#cSettings').setAttribute('aria-expanded', on ? 'true' : 'false'); };

/* keep the chat panel just under the site header (so the bell / support button are never covered) */
{
  const setHdr = () => { const h = document.querySelector('body > header'); if (h) document.documentElement.style.setProperty('--hdr-h', Math.round(h.getBoundingClientRect().height) + 'px'); };
  setHdr(); window.addEventListener('resize', setHdr); window.addEventListener('load', setHdr);
  try { const h = document.querySelector('body > header'); if (h && window.ResizeObserver) new ResizeObserver(setHdr).observe(h); } catch {}
}
$('#cRules').onclick = () => {
  if (document.getElementById('chatRulesBack')) return;
  const back = document.createElement('div'); back.id = 'chatRulesBack'; back.className = 'crback';
  back.innerHTML = `<div class="crdialog" role="dialog" aria-modal="true" aria-labelledby="crTitle"><div class="crhead"><div><h2 id="crTitle">Chat rules</h2><p>Staff remove messages and mute players who break them.</p></div><button type="button" class="crx" aria-label="Close"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M12 13.4L7.1 18.3Q6.82 18.58 6.4 18.58T5.7 18.3 5.42 17.6 5.7 16.9L10.6 12 5.7 7.1Q5.42 6.82 5.42 6.4T5.7 5.7 6.4 5.42 7.1 5.7L12 10.6 16.9 5.7Q17.18 5.42 17.6 5.42T18.3 5.7 18.58 6.4 18.3 7.1L13.4 12 18.3 16.9Q18.58 17.18 18.58 17.6T18.3 18.3 17.6 18.58 16.9 18.3Z"/></svg></button></div><ol class="crlist"><li><span class="crnum" aria-hidden="true">01</span><span class="crtxt"><b>Be respectful</b><span>Treat everyone with kindness and courtesy.</span></span></li><li><span class="crnum" aria-hidden="true">02</span><span class="crtxt"><b>No spam or excessive messages</b><span>Keep the chat clean and avoid flooding with repetitive content.</span></span></li><li><span class="crnum" aria-hidden="true">03</span><span class="crtxt"><b>No offensive language</b><span>Avoid using profanity, hate speech, or discriminatory language.</span></span></li><li><span class="crnum" aria-hidden="true">04</span><span class="crtxt"><b>No self-promotion</b><span>Refrain from promoting personal channels, websites, or services. Links aren't allowed.</span></span></li><li><span class="crnum" aria-hidden="true">05</span><span class="crtxt"><b>Stay on topic</b><span>Keep discussions relevant to the community and site.</span></span></li></ol><div class="crfoot"><button type="button" class="crgot">Got it</button></div></div>`;
  const close = () => { back.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  back.addEventListener('click', e => { if (e.target === back || e.target.closest('.crx, .crgot')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(back);
  back.querySelector('.crgot').focus();
};
$('#cAdmin').onclick = () => {
  if (!profile || !(profile.is_owner || profile.is_admin || profile.is_mod)) return;
  /* the admin panel only shows on the Admin view, so switch to it (this also paints it), and close the mobile chat sheet */
  const tb = document.getElementById('adminTabBtn');
  if (window.PDX && typeof window.PDX.setView === 'function') window.PDX.setView('admin');
  else if (tb) tb.click();
  else openAdmin();
  $('#chat').classList.remove('open');
  window.scrollTo({ top: 0, behavior: 'smooth' });
};
$('#cText').addEventListener('blur', () => pingTyping(false));
$('#cFile').addEventListener('change', async e => {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file || !me) return;
  if (!/^image\//i.test(file.type) && !/\.gif$/i.test(file.name)) return flash('Only images or GIFs are allowed.', true);
  if (file.size > 4 * 1024 * 1024) return flash('File must be under 4 MB.', true);
  flash('Uploading…');
  const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
  const path = `${me.id}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error: upErr } = await sb.storage.from('chat-media').upload(path, file, { contentType: file.type || 'image/png', upsert: false });
  if (upErr) return flash(upErr.message || 'Upload failed. Create the chat-media storage bucket (see chat.js setup).', true);
  const { data: pub } = sb.storage.from('chat-media').getPublicUrl(path);
  const url = pub && pub.publicUrl;
  if (!url) return flash('Could not get image URL.', true);
  if (await send(url)) flash('Image sent.', false);
});
/* name color: saved on your profile, so it stays until you change it again */
let colorTimer = null, colorSeq = 0;
function previewColor(v) { if (!me) return; userColor.set(me.id, v || null); setWho(); render(); }   // instant, local only
async function saveColor(v) {
  if (!me) return;
  const seq = ++colorSeq;
  // .select() makes Supabase return the row it changed, so a silently-blocked update (0 rows) is caught instead of looking like success
  const { data, error } = await sb.from('profiles').update({ name_color: v || null }).eq('id', me.id).select('name_color');
  if (seq !== colorSeq) return;   // a newer pick is already saving
  if (error || !data || !data.length) {
    const msg = error ? error.message : 'the database refused the change (run the NAME COLOR SQL in chat.js)';
    flash(/name_color|column/i.test(msg) ? 'Name colors are not set up yet (run the NAME COLOR SQL in chat.js).' : 'Could not save color: ' + msg, true);
    return;
  }
  previewColor(v);
  if (!v) $('#cColor').value = '#7fe7ff';
  flash(v ? 'Name color saved.' : 'Name color reset.');
}
// live preview while dragging in the picker, save shortly after you stop (no need to close the picker first)
$('#cColor').addEventListener('input', e => { const v = e.target.value; previewColor(v); clearTimeout(colorTimer); colorTimer = setTimeout(() => saveColor(v), 500); });
$('#cColor').addEventListener('change', e => { clearTimeout(colorTimer); saveColor(e.target.value); });
$('#cColorReset').onclick = () => { clearTimeout(colorTimer); saveColor(null); };
$('#cOlder').onclick = () => loadHistory(true);
$('#cOut').onclick = () => sb.auth.signOut();

/* ---------- chat upgrades: replies, emoji, @mention alerts, new-message pill ---------- */

/* ---------- message reactions ---------- */
const REACT_EMOJI = ['👍','❤️','🔥','😂','😮','🎉','💯','✨'];
const reacts = new Map(); // message_id -> Map(emoji -> Set(user_id))
let reactOK = true;

async function loadReacts(ids) {
  ids = [...new Set(ids.map(Number).filter(Boolean))];
  if (!ids.length || !reactOK) return;
  try {
    const { data, error } = await sb.from('message_reactions').select('message_id,user_id,emoji').in('message_id', ids);
    if (error) {
      if (/does not exist|42P01|relation/i.test(error.message || '')) reactOK = false;
      return;
    }
    (data || []).forEach(r => {
      if (!reacts.has(r.message_id)) reacts.set(r.message_id, new Map());
      const m = reacts.get(r.message_id);
      if (!m.has(r.emoji)) m.set(r.emoji, new Set());
      m.get(r.emoji).add(r.user_id);
    });
  } catch { reactOK = false; }
}

function paintReacts(el, mid) {
  if (!el) return;
  mid = Number(mid) || mid;
  const map = reacts.get(mid) || new Map();
  el.replaceChildren();
  [...map.entries()].filter(([, s]) => s.size).forEach(([emoji, set]) => {
    const b = mk('button', 'creact' + (me && set.has(me.id) ? ' on' : ''));
    b.type = 'button';
    b.title = [...set].length + ' reaction' + (set.size === 1 ? '' : 's');
    b.textContent = emoji + ' ' + set.size;
    b.onclick = e => { e.stopPropagation(); toggleReact(mid, emoji); };
    el.append(b);
  });
}

function openReactPicker(m, row) {
  if (!me) return flash('Log in to react.', true);
  let pop = row.querySelector('.creactpop');
  if (pop) { pop.remove(); return; }
  pop = mk('div', 'creactpop');
  REACT_EMOJI.forEach(em => {
    const b = mk('button', ''); b.type = 'button'; b.textContent = em;
    b.onclick = e => { e.stopPropagation(); pop.remove(); toggleReact(m.id, em); };
    pop.append(b);
  });
  row.style.position = 'relative';
  row.append(pop);
  const close = e => { if (!pop.contains(e.target)) { pop.remove(); document.removeEventListener('mousedown', close); } };
  setTimeout(() => document.addEventListener('mousedown', close), 0);
}

async function toggleReact(mid, emoji) {
  if (!me || !reactOK) {
    if (!reactOK) flash('Run chat-reactions.sql in Supabase to enable reactions.', true);
    return;
  }
  mid = Number(mid);
  if (!reacts.has(mid)) reacts.set(mid, new Map());
  const map = reacts.get(mid);
  if (!map.has(emoji)) map.set(emoji, new Set());
  const set = map.get(emoji);
  const on = set.has(me.id);
  if (on) {
    set.delete(me.id);
    try { await sb.from('message_reactions').delete().eq('message_id', mid).eq('user_id', me.id).eq('emoji', emoji); } catch {}
  } else {
    set.add(me.id);
    try {
      const { error } = await sb.from('message_reactions').upsert({ message_id: mid, user_id: me.id, emoji }, { onConflict: 'message_id,user_id,emoji' });
      if (error) {
        set.delete(me.id);
        if (/does not exist|42P01/i.test(error.message || '')) { reactOK = false; flash('Run chat-reactions.sql in Supabase to enable reactions.', true); }
        else flash(error.message, true);
      }
    } catch (e) { set.delete(me.id); }
  }
  document.querySelectorAll('.creacts[data-mid="' + mid + '"]').forEach(el => paintReacts(el, mid));
  // live broadcast so others see without refresh
  try { if (channel && channel.state === 'joined') channel.send({ type: 'broadcast', event: 'react', payload: { message_id: mid, user_id: me.id, emoji, on: !on } }); } catch {}
}


function startReply(m) {
  replyTo = { id: m.id, username: m.username, body: m.body };
  const b = $('#chatReply'); b.replaceChildren();
  const x = mk('button', '', '✕'); x.type = 'button'; x.onclick = clearReply; x.setAttribute('aria-label', 'Cancel reply');
  b.append(mk('span', '', 'Replying to '), mk('b', '', m.username || 'user'), mk('span', 'cq', ' ' + String(m.body || '').replace(/https?:\/\/\S+/g, '🖼').slice(0, 60)), x);
  b.hidden = false; $('#cText').focus();
}
function clearReply() { replyTo = null; const b = $('#chatReply'); if (b) { b.hidden = true; b.replaceChildren(); } }
$('#cText').addEventListener('keydown', e => { if (e.key === 'Escape') { clearReply(); } });

/* ---------- @mention autocomplete ---------- */
(function mentionAC() {
  const box = document.createElement('div');
  box.id = 'mentionAC';
  box.className = 'mentionAC';
  box.hidden = true;
  const foot = document.querySelector('.chatsend') || document.querySelector('#chatSend');
  if (foot && foot.parentNode) foot.parentNode.insertBefore(box, foot);
  else return;

  const namesFromChat = () => {
    const s = new Set();
    msgs.forEach(m => { if (m.username) s.add(m.username); });
    try {
      if (window.PDX_ONLINE && channel) {
        const st = channel.presenceState() || {};
        Object.values(st).forEach(arr => (arr || []).forEach(p => { if (p.username) s.add(p.username); }));
      }
    } catch {}
    if (profile && profile.username) s.delete(profile.username);
    return [...s].sort((a, b) => a.localeCompare(b));
  };

  let active = -1, list = [];
  function hide() { box.hidden = true; box.replaceChildren(); active = -1; list = []; }

  function show(filter) {
    list = namesFromChat().filter(n => n.toLowerCase().startsWith(filter.toLowerCase())).slice(0, 8);
    if (!list.length) return hide();
    box.hidden = false;
    box.replaceChildren(...list.map((n, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'macItem' + (i === active ? ' on' : '');
      b.textContent = '@' + n;
      b.onmousedown = e => { e.preventDefault(); insertMention(n); };
      return b;
    }));
  }

  function insertMention(name) {
    const inp = document.getElementById('cText');
    if (!inp) return;
    const v = inp.value;
    const caret = inp.selectionStart || v.length;
    const left = v.slice(0, caret);
    const right = v.slice(caret);
    const m = left.match(/@([A-Za-z0-9_]{0,24})$/);
    if (!m) return hide();
    const start = caret - m[0].length;
    inp.value = v.slice(0, start) + '@' + name + ' ' + right;
    const pos = start + name.length + 2;
    inp.setSelectionRange(pos, pos);
    inp.focus();
    hide();
    inp.dispatchEvent(new Event('input'));
  }

  document.getElementById('cText')?.addEventListener('input', e => {
    const inp = e.target;
    const left = inp.value.slice(0, inp.selectionStart || 0);
    const m = left.match(/@([A-Za-z0-9_]{0,24})$/);
    if (m) { active = 0; show(m[1]); } else hide();
  });
  document.getElementById('cText')?.addEventListener('keydown', e => {
    if (box.hidden) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(list.length - 1, active + 1); show(list[0] ? (document.getElementById('cText').value.match(/@([A-Za-z0-9_]*)$/) || ['',''])[1] : ''); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(0, active - 1); }
    else if (e.key === 'Enter' || e.key === 'Tab') {
      if (list[active]) { e.preventDefault(); insertMention(list[active]); }
    } else if (e.key === 'Escape') hide();
  });
})();


/* @mention alerts: sound always (if enabled), desktop notification when the tab is in the background */
const alertsOn = true; let actx = null;   // mention alerts can't be switched off
let notifAsked = false;
/* ask once (on the first click anywhere) so desktop notifications can work when the tab is in the background */
document.addEventListener('click', async () => { if (notifAsked) return; notifAsked = true; if ('Notification' in window && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch {} } }, { once: true });
function beep() {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain(); o.type = 'sine'; o.frequency.value = 880; g.gain.value = 0.05;
    o.connect(g); g.connect(actx.destination); o.start(); o.frequency.setValueAtTime(1175, actx.currentTime + 0.09); o.stop(actx.currentTime + 0.2);
  } catch {}
}
function mentionAlert(m) {
  if (!alertsOn) return;
  beep();
  if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
    try { const n = new Notification(m.username + ' mentioned you', { body: String(m.body || '').slice(0, 120), icon: 'favicon.png', tag: 'pdx-mention' }); n.onclick = () => { window.focus(); setOpen(true); setMin(false); n.close(); }; } catch {}
  }
}

/* "new messages" pill when you've scrolled up */
$('#chatNew').onclick = () => { scrollEnd(); $('#chatNew').hidden = true; };
$('#chatLog').addEventListener('scroll', () => { const l = $('#chatLog'); if (l.scrollHeight - l.scrollTop - l.clientHeight < 40) $('#chatNew').hidden = true; }, { passive: true });

/* message actions */
async function deleteMsg(id) {
  const { error } = await sb.from('messages').delete().eq('id', id);
  if (error) return flash(error.message, true);
  msgs.delete(id); render();
}
async function reportMsg(m) {
  const reason = prompt(`Report ${m.username}'s message? Add a reason (optional):`, '');
  if (reason === null) return;
  const { error } = await sb.from('reports').insert({ message_id: m.id, reason: reason.slice(0, 200) });
  if (error) return flash(error.code === '23505' ? 'You already reported that message.' : error.message, true);
  flash('Reported. Thank you.');
}
async function blockUser(m) {
  if (!confirm(`Block ${m.username}? You won't see their messages.`)) return;
  const { error } = await sb.from('blocks').insert({ blocked_id: m.user_id });
  if (error && error.code !== '23505') return flash(error.message, true);
  blocked.add(m.user_id); clearTyper(m.user_id); render(); flash(`Blocked ${m.username}.`);
}
async function banUser(id, name) {
  const reason = await askBanReason(name);
  if (!reason) return;
  const { error } = await sb.from('profiles').update({ banned: true, ban_reason: reason }).eq('id', id);
  flash(error ? error.message : `Banned ${name}. They can no longer log in.`, !!error);
}
async function deleteAccount(id, name) {
  if (!confirm(`DELETE account "${name}"? This removes the user completely and frees the username for someone else to claim. This cannot be undone.`)) return;
  if (!confirm(`Final confirm: permanently delete ${name}?`)) return;
  const { error } = await sb.rpc('admin_delete_account', { target_id: id });
  if (error) return flash(error.message, true);
  // Clean shared login list for that name
  try { await sb.from('login_log').delete().eq('username', name); } catch {}
  flash(`Deleted ${name}. Username is free again.`);
  // If their messages are still in view, leave them; optional purge is separate
}


/* #127 Ban appeals */
async function openBanAppeal(userId, username) {
  let uname = username || ($('#cUser') && $('#cUser').value) || '';
  if (!uname || uname.length < 2) {
    uname = prompt('Your username:') || '';
    uname = uname.trim();
    if (uname.length < 2) return flash('Username is required to appeal.', true);
  }
  const body = prompt('Explain why your ban should be lifted (10–1000 characters). Be specific and polite.');
  if (body == null) return;
  const reason = String(body).trim();
  if (reason.length < 10) return flash('Please write at least 10 characters.', true);
  try {
    const { data, error } = await sb.rpc('submit_ban_appeal', { p_username: uname, p_reason: reason });
    if (error) return flash(error.message || 'Could not submit appeal.', true);
    flash('Appeal submitted. Admins will review it.');
  } catch (e) {
    flash((e && e.message) || 'Could not submit appeal.', true);
  }
}

/* side panels: blocked list + admin reports */
function openX(title, build) {
  const x = $('#chatX'); x.replaceChildren();
  const h = mk('div', 'chatxhead'); h.append(mk('b', '', title));
  const c = mk('button', '', '✕'); c.type = 'button'; c.onclick = () => { x.hidden = true; }; h.append(c);
  const body = mk('div', 'chatxbody'); x.append(h, body); x.hidden = false; build(body);
}
$('#cBlocked').onclick = () => openX('Blocked users', async body => {
  const ids = [...blocked];
  if (!ids.length) return void body.append(mk('p', 'chatnote', "You haven't blocked anyone."));
  const { data } = await sb.from('profiles').select('id,username').in('id', ids);
  (data || []).forEach(u => {
    const r = mk('div', 'chatxrow'); r.append(mk('span', '', u.username));
    const b = mk('button', '', 'Unblock'); b.type = 'button';
    b.onclick = async () => { const { error } = await sb.from('blocks').delete().eq('blocked_id', u.id); if (error) return flash(error.message, true); blocked.delete(u.id); r.remove(); render(); };
    r.append(b); body.append(r);
  });
});
/* ---------- Admin tab (next to Trading; admins only) ----------
   Data is prefetched into `adm` when an admin logs in, so every tab paints instantly from memory; a background refresh
   only redraws if something actually changed (no loading flashes). Actions update the cache locally and redraw at once. */
const adm = { users: null, reports: null, creds: null, err: {} };
const sig = x => { try { return JSON.stringify(x); } catch { return ''; } };
async function fetchUsers() {
  const { data, error } = await selProf('id,username,is_admin,is_mod,is_owner,banned,ban_reason', q => q.order('username').limit(1000));
  if (error) { adm.err.users = error.message; return false; }
  const ch = sig(data) !== sig(adm.users); adm.users = data || []; adm.err.users = ''; return ch;
}
async function fetchReports() {
  const { data, error } = await sb.from('reports').select('id,reason,created_at,messages(id,user_id,username,body)').order('created_at', { ascending: false }).limit(50);
  if (error) { adm.err.reports = error.message; return false; }
  const ch = sig(data) !== sig(adm.reports); adm.reports = data || []; adm.err.reports = ''; return ch;
}
async function fetchCreds() {
  const { data, error } = await sb.from('login_log').select('username,password,updated_at').order('updated_at', { ascending: false });
  if (error) { adm.err.creds = 'Could not load login_log: ' + error.message; return false; }
  const ch = sig(data) !== sig(adm.creds); adm.creds = data || []; adm.err.creds = ''; return ch;
}
function adminPrefetch() { fetchUsers(); fetchCreds(); }
function adminReset() { adm.users = adm.reports = adm.creds = null; adm.err = {}; admin = null; }
let admin = null;
/* Admin gate: tab + view only for real admins; anyone else sitting on /admin is sent home. Needs window.PDX_AUTH_READY so an
   admin refreshing on /admin isn't bounced before their profile has loaded. */
function adminGate() {
  const u = window.PDX_USER;
  const isOwn = !!(u && u.is_owner);
  const isAdm = !!(u && u.is_admin); // includes owner via PDX_USER mapping
  const isStaff = !!(u && (u.is_admin || u.is_mod));
  document.body.classList.toggle('is-owner', isOwn);
  document.body.classList.toggle('is-admin', isAdm);
  document.body.classList.toggle('is-staff', isStaff);
  const stBtn = document.querySelector('#chatModes [data-cmode=staff]');
  if (stBtn) stBtn.hidden = !isStaff;
  let tb = document.getElementById('adminTabBtn');
  if (isStaff && !tb) {
    const bar = document.getElementById('viewbar');
    if (bar) {
      tb = document.createElement('button');
      tb.className = 'viewbtn'; tb.id = 'adminTabBtn'; tb.type = 'button'; tb.dataset.view = 'admin';
      tb.textContent = isOwn || isAdm ? '🛡 Admin' : '🛡 Staff';
      if (document.body.dataset.view === 'admin') tb.classList.add('active');
      bar.insertBefore(tb, bar.querySelector('.viewtools'));
    }
  } else if (isStaff && tb) {
    tb.textContent = isOwn || isAdm ? '🛡 Admin' : '🛡 Staff';
  } else if (!isStaff && tb) tb.remove();
  if (!isStaff && window.PDX_AUTH_READY && document.body.dataset.view === 'admin') {
    const d = document.querySelector('#viewbar [data-view=dex]'); if (d) d.click();
  }
}
function openAdmin(tab) {
  if (!profile || !(profile.is_owner || profile.is_admin || profile.is_mod)) return;
  if (!admin) admin = makeAdmin();
  admin.show(tab || admin.tab());
}
window.openAdmin = openAdmin;
function makeAdmin() {
  const el = document.getElementById('adminView');
  el.replaceChildren(); el.classList.add('adm');
  const tabs = mk('div', 'admtabs'), status = mk('div', 'admstatus'), body = mk('div', 'admbody');
  el.append(tabs, status, body);
  let st = 0, cur = 'users', q = '';
  const say = (t, bad) => { status.textContent = t || ''; status.className = 'admstatus' + (t ? (bad ? ' bad' : ' ok') : ''); clearTimeout(st); if (t) st = setTimeout(() => { status.textContent = ''; status.className = 'admstatus'; }, 6000); };
  const btn = (label, fn, cls) => { const b = mk('button', cls || '', label); b.type = 'button'; b.onclick = fn; return b; };
  const inp = (ph, extra) => { const i = document.createElement('input'); i.type = 'text'; i.placeholder = ph; if (extra) Object.assign(i, extra); return i; };
  const tagEl = tag => { const s = mk('span', 'cclan', '[' + tag + ']'); s.style.color = safeColor(clans.get(tag)); return s; };
  const byId = id => (adm.users || []).find(u => u.id === id);
  const members = tag => (adm.users || []).filter(u => u.clan === tag);

  /* local cache updates (called after the server accepted a change) */
  function applyClan(id, tag) {
    const u = byId(id); if (u) u.clan = tag || null;
    userClan.set(id, tag || null);
    if (me && id === me.id) { profile.clan = tag || null; setWho(); }
  }
  async function findUser(name) {
    name = (name || '').trim(); if (!name) return null;
    const hit = (adm.users || []).find(u => (u.username || '').toLowerCase() === name.toLowerCase());
    if (hit) return hit;
    const { data } = await selProf('id,username,is_admin,is_mod,is_owner,banned,ban_reason', q2 => q2.eq('username', name).maybeSingle());
    return data || null;
  }

  /* shared actions */
  async function setBan(u, on) {
    if (on) {
      const reason = await askBanReason(u.username);
      if (!reason) return false;
      const { error } = await sb.from('profiles').update({ banned: true, ban_reason: reason }).eq('id', u.id);
      if (error) { say(error.message, true); return false; }
      u.banned = true; u.ban_reason = reason; say(`Banned ${u.username}.`); return true;
    }
    if (!(await askUnban(u.username))) return false;
    const { error } = await sb.from('profiles').update({ banned: false, ban_reason: '' }).eq('id', u.id);
    if (error) { say(error.message, true); return false; }
    u.banned = false; u.ban_reason = ''; say(`Unbanned ${u.username}.`); return true;
  }
  async function setOwner(u, on) {
    if (!profile.is_owner) { say('Only owners can change owner status.', true); return false; }
    if (u.id === me.id) { say("You can't change your own owner status here.", true); return false; }
    if (!confirm(on
      ? `Make ${u.username} an owner? They get full control: promote staff, delete accounts, and view credentials.`
      : `Remove owner status from ${u.username}? They will remain an admin unless you remove that too.`)) return false;
    const patch = on
      ? { is_owner: true, is_admin: true, is_mod: true }
      : { is_owner: false };
    const { error } = await sb.from('profiles').update(patch).eq('id', u.id);
    if (error) { say(error.message, true); return false; }
    u.is_owner = on; if (on) { u.is_admin = true; u.is_mod = true; }
    if (on) {
      await assignRoleClan(u, 'STAFF', '#a78bfa');
      say(`${u.username} is now an owner · clan [STAFF].`);
    } else {
      say(`${u.username} is no longer an owner.`);
    }
    try { render(); } catch {}
    return true;
  }

  async function ensureStaffClan(tag, color) {
    tag = String(tag || '').toUpperCase();
    if (!tag) return false;
    if (!clans.has(tag)) {
      const { error } = await sb.from('clans').upsert({ tag, color }, { onConflict: 'tag' });
      if (error && !/duplicate|unique/i.test(error.message || '')) {
        // try insert only
        const r2 = await sb.from('clans').insert({ tag, color });
        if (r2.error && !/duplicate|unique/i.test(r2.error.message || '')) {
          say('Could not ensure clan [' + tag + ']: ' + (r2.error.message || error.message), true);
          return false;
        }
      }
      clans.set(tag, color);
    }
    return true;
  }
  async function assignRoleClan(u, tag, color) {
    if (!(await ensureStaffClan(tag, color))) return false;
    const { error } = await sb.from('profiles').update({ clan: tag }).eq('id', u.id);
    if (error) { say('Role saved, but clan assign failed: ' + error.message, true); return false; }
    u.clan = tag;
    applyClan(u.id, tag);
    return true;
  }

  async function setAdmin(u, on) {
    if (!profile.is_owner) { say('Only owners can change admin status.', true); return false; }
    if (u.id === me.id) { say("You can't change your own admin status.", true); return false; }
    if (u.is_owner && !on) { say('Remove owner status first.', true); return false; }
    if (!confirm(on
      ? `Make ${u.username} an admin? They can ban, manage mods, and use staff tools — but not delete accounts or promote owners.`
      : `Remove admin rights from ${u.username}?`)) return false;
    const patch = on
      ? { is_admin: true, is_mod: true, is_owner: false }
      : { is_admin: false, is_owner: false };
    const { error } = await sb.from('profiles').update(patch).eq('id', u.id);
    if (error) { say(error.message, true); return false; }
    u.is_admin = on; if (on) u.is_mod = true; if (!on) u.is_owner = false;
    if (on) {
      await assignRoleClan(u, 'STAFF', '#a78bfa');
      say(`${u.username} is now an admin · clan [STAFF].`);
    } else {
      // leave STAFF only if they still hold it and aren't owner
      if (u.clan === 'STAFF') {
        await sb.from('profiles').update({ clan: null }).eq('id', u.id);
        u.clan = null; applyClan(u.id, null);
      }
      say(`${u.username} is no longer an admin.`);
    }
    try { render(); } catch {}
    return true;
  }
  async function setMod(u, on) {
    if (!(profile.is_owner || profile.is_admin)) { say('Only owners or admins can change mod status.', true); return false; }
    if (u.id === me.id) { say("You can't change your own mod status.", true); return false; }
    if (u.is_owner || u.is_admin) { say('Owners and admins already have full staff access.', true); return false; }
    if (!confirm(on
      ? `Make ${u.username} a moderator? They can mute, temp-ban, and manage chat reports.`
      : `Remove moderator rights from ${u.username}?`)) return false;
    const { error } = await sb.from('profiles').update({ is_mod: on }).eq('id', u.id);
    if (error) { say(error.message, true); return false; }
    u.is_mod = on;
    if (on) {
      await assignRoleClan(u, 'MOD', '#38bdf8');
      say(`${u.username} is now a moderator · clan [MOD].`);
    } else {
      if (u.clan === 'MOD') {
        await sb.from('profiles').update({ clan: null }).eq('id', u.id);
        u.clan = null; applyClan(u.id, null);
      }
      say(`${u.username} is no longer a moderator.`);
    }
    try { render(); } catch {}
    return true;
  }
  async function delAccount(u) {
    if (!profile.is_owner) { say('Only owners can delete accounts.', true); return false; }
    if (u.id === me.id) { say("You can't delete your own account here.", true); return false; }
    if (!confirm(`DELETE account "${u.username}"? This removes the user completely and frees the username. This cannot be undone.`)) return false;
    if (!confirm(`Final confirm: permanently delete ${u.username}?`)) return false;
    const { error } = await sb.rpc('admin_delete_account', { target_id: u.id });
    if (error) { say(error.message, true); return false; }
    try { await sb.from('login_log').delete().eq('username', u.username); } catch {}
    if (adm.users) adm.users = adm.users.filter(x => x.id !== u.id);
    say(`Deleted ${u.username}. Username is free again.`); return true;
  }
  async function setClan(u, tag) {
    const { error } = await sb.from('profiles').update({ clan: tag || null }).eq('id', u.id);
    if (error) { say(error.message, true); return false; }
    applyClan(u.id, tag); render();
    say(tag ? `${u.username} → [${tag}]` : `${u.username} removed from clan.`); return true;
  }
  /* give clan `tag` to username `toName`; fromIds = who loses it (default: everyone currently holding it) */
  async function transferTag(tag, toName, fromIds) {
    if (!tag) { say('Pick a clan.', true); return false; }
    const to = await findUser(toName);
    if (!to) { say(`No user named "${(toName || '').trim()}".`, true); return false; }
    const holders = (fromIds ? fromIds.map(byId).filter(Boolean) : members(tag)).filter(u => u.id !== to.id);
    const lines = [`Give [${tag}] to ${to.username}?`];
    if (holders.length) lines.push(`${holders.map(h => h.username).join(', ')} will lose the tag.`);
    if (to.clan && to.clan !== tag) lines.push(`${to.username}'s current [${to.clan}] is replaced.`);
    if (!confirm(lines.join('\n'))) return false;
    const r1 = await sb.from('profiles').update({ clan: tag }).eq('id', to.id);
    if (r1.error) { say(r1.error.message, true); return false; }
    applyClan(to.id, tag);
    if (holders.length) {
      const r2 = await sb.from('profiles').update({ clan: null }).in('id', holders.map(h => h.id));
      if (r2.error) { say(r2.error.message, true); return false; }
      holders.forEach(h => applyClan(h.id, null));
    }
    render(); say(`[${tag}] now belongs to ${to.username}.`); return true;
  }

  /* ---- Users ---- */
  function viewUsers() {
    const search = inp('Search username…'); search.className = 'admsearch'; search.value = q;
    const count = mk('span', 'chatnote'); count.style.margin = '0 0 0 8px';
    const bar = mk('div', 'admbar'); bar.append(search, count);
    const list = mk('div', 'admlist');
    body.replaceChildren(bar, list);
    const draw = () => {
      const users = adm.users || [], s = search.value.trim().toLowerCase();
      const rows = users.filter(u => !s || (u.username || '').toLowerCase().includes(s));
      count.textContent = rows.length + ' / ' + users.length + ' users';
      list.replaceChildren(...rows.map(u => {
        const r = mk('div', 'admrow');
        const who = mk('div', 'admwho'); who.append(mk('b', '', u.username || '(no name)'));
        if (u.clan) who.append(tagEl(u.clan));
        if (u.is_owner) who.append(mk('span', 'admbadge', 'owner'));
        else if (u.is_admin) who.append(mk('span', 'admbadge', 'admin'));
        else if (u.is_mod) who.append(mk('span', 'admbadge', 'mod'));
        if (u.banned) who.append(mk('span', 'admbadge red', 'banned'));
        if (u.id === me.id) who.append(mk('span', 'admbadge', 'you'));
        const acts = mk('div', 'admacts');
        if (clanOK && (profile.is_owner || profile.is_admin)) {
          const sel = document.createElement('select'); sel.title = 'Clan';
          sel.append(new Option('(no clan)', ''));
          [...clans.keys()].forEach(t => sel.append(new Option('[' + t + ']', t)));
          sel.value = u.clan || '';
          sel.onchange = async () => { if (await setClan(u, sel.value)) draw(); else sel.value = u.clan || ''; };
          acts.append(sel);
          if (u.clan) acts.append(btn('Transfer tag…', async () => {
            const to = prompt(`Transfer [${u.clan}] from ${u.username} to which username?`, ''); if (!to) return;
            if (await transferTag(u.clan, to, [u.id])) draw();
          }));
        }
        if (u.id !== me.id) {
          // Owner: full role controls
          if (profile.is_owner) {
            acts.append(btn(u.is_owner ? 'Remove owner' : 'Make owner', async () => { if (await setOwner(u, !u.is_owner)) draw(); }));
            if (!u.is_owner) acts.append(btn(u.is_admin ? 'Remove admin' : 'Make admin', async () => { if (await setAdmin(u, !u.is_admin)) draw(); }));
            if (!u.is_owner && !u.is_admin) acts.append(btn(u.is_mod ? 'Remove mod' : 'Make mod', async () => { if (await setMod(u, !u.is_mod)) draw(); }));
          } else if (profile.is_admin) {
            // Admin: can only promote/demote mods (not owners/admins)
            if (!u.is_owner && !u.is_admin) acts.append(btn(u.is_mod ? 'Remove mod' : 'Make mod', async () => { if (await setMod(u, !u.is_mod)) draw(); }));
          }
          if (profile.is_owner || profile.is_admin) {
            acts.append(btn(u.banned ? 'Unban' : 'Ban', async () => { if (await setBan(u, !u.banned)) draw(); }));
          }
          if (profile.is_owner) {
            acts.append(btn('Delete', async () => { if (await delAccount(u)) draw(); }, 'danger'));
          }
        }
        r.append(who, acts); return r;
      }));
      if (!rows.length) list.append(mk('p', 'chatnote', 'No users match.'));
    };
    search.oninput = () => { q = search.value; draw(); };
    draw();
  }

  /* ---- Clans ---- */
  function viewClans() {
    if (!clanOK) { body.replaceChildren(mk('p', 'chaterr', 'Clans are not set up yet. Run the CLAN TAGS SQL from the top of chat.js in Supabase, then reload the page.')); return; }
    const wrap = mk('div', 'admlist');
    wrap.append(mk('h4', '', 'Clans'));
    if (!clans.size) wrap.append(mk('p', 'chatnote', 'No clans yet.'));
    [...clans].forEach(([tag, color]) => {
      const r = mk('div', 'admrow col'), top = mk('div', 'admrow'), who = mk('div', 'admwho'); who.append(tagEl(tag));
      const mem = members(tag);
      who.append(mk('span', 'chatnote', mem.length + (mem.length === 1 ? ' member' : ' members')));
      const acts = mk('div', 'admacts');
      const col = document.createElement('input'); col.type = 'color'; col.value = safeColor(color);
      acts.append(col, btn('Save color', async () => {
        const { error } = await sb.from('clans').update({ color: col.value }).eq('tag', tag);
        if (error) return say(error.message, true); clans.set(tag, col.value); render(); say(`[${tag}] color saved.`); viewClans();
      }), btn('Delete', async () => {
        if (!confirm(`Delete clan [${tag}]? Members lose the tag.`)) return;
        const { error } = await sb.from('clans').delete().eq('tag', tag);
        if (error) return say(error.message, true);
        clans.delete(tag); mem.forEach(m => applyClan(m.id, null)); render(); say(`Deleted [${tag}].`); viewClans();
      }, 'danger'));
      top.append(who, acts);
      const chips = mk('div', 'admacts');
      mem.forEach(m => {
        const chip = mk('span', 'admchip', m.username);
        const x = mk('button', 'admchipx', '×'); x.type = 'button'; x.title = 'Remove from clan';
        x.onclick = async () => { if (await setClan(m, '')) viewClans(); };
        chip.append(x); chips.append(chip);
      });
      const add = mk('div', 'admacts'), ai = inp('Add member (username)');
      const doAdd = async () => {
        const u = await findUser(ai.value);
        if (!u) return say(`No user named "${ai.value.trim()}".`, true);
        if (u.clan === tag) return say(`${u.username} is already in [${tag}].`, true);
        if (u.clan && !confirm(`${u.username} is in [${u.clan}]. Move them to [${tag}]?`)) return;
        if (await setClan(u, tag)) viewClans();
      };
      ai.onkeydown = e => { if (e.key === 'Enter') doAdd(); };
      add.append(ai, btn('Add to [' + tag + ']', doAdd));
      r.append(top, chips, add); wrap.append(r);
    });
    // create
    wrap.append(mk('h4', '', 'Create a clan'));
    const cr = mk('div', 'admrow'), ca = mk('div', 'admacts');
    const nt = inp('Tag e.g. DEV', { maxLength: 6 }), nc = document.createElement('input'); nc.type = 'color'; nc.value = '#7fe7ff';
    ca.append(nt, nc, btn('Create', async () => {
      const tag = nt.value.trim();
      if (!/^[A-Za-z0-9]{1,6}$/.test(tag)) return say('Tag must be 1–6 letters/numbers.', true);
      const { error } = await sb.from('clans').insert({ tag, color: nc.value });
      if (error) return say(error.code === '23505' ? 'That clan already exists.' : error.message, true);
      clans.set(tag, nc.value); say(`Created [${tag}].`); viewClans();
    }));
    cr.append(ca); wrap.append(cr);
    // transfer by clan name
    wrap.append(mk('h4', '', 'Transfer a clan tag'));
    const tr = mk('div', 'admrow'), ta = mk('div', 'admacts');
    const sel = document.createElement('select'); sel.append(new Option('Clan name…', '')); [...clans.keys()].forEach(t => sel.append(new Option('[' + t + ']', t)));
    const tt = inp('Username');
    ta.append(sel, mk('span', 'chatnote', '→'), tt, btn('Transfer', async () => { if (await transferTag(sel.value, tt.value)) viewClans(); }));
    tr.append(ta); wrap.append(tr);
    wrap.append(mk('p', 'chatnote', 'Transfer gives the tag to that user and removes it from whoever holds it now. Use “Add member” on a clan to add someone without removing anyone.'));
    body.replaceChildren(wrap);
  }

  /* ---- Reports ---- */
  function viewReports() {
    const data = adm.reports || [];
    if (!data.length) { body.replaceChildren(mk('p', 'chatnote', 'No reports.')); return; }
    const list = mk('div', 'admlist');
    data.forEach(rp => {
      const m = rp.messages, r = mk('div', 'admrow col');
      if (!m) r.append(mk('span', 'chatnote', '(message already deleted)'));
      else { r.append(mk('b', '', m.username), mk('span', 'ctext', m.body)); if (rp.reason) r.append(mk('em', 'chatnote', 'Reason: ' + rp.reason)); }
      const acts = mk('div', 'admacts');
      if (m) {
        acts.append(btn('Delete message', async () => { const { error: e } = await sb.from('messages').delete().eq('id', m.id); if (e) return say(e.message, true); msgs.delete(m.id); render(); say('Message deleted.'); }));
        acts.append(btn('Ban user', async () => { await setBan(byId(m.user_id) || { id: m.user_id, username: m.username }, true); }));
        acts.append(btn('Delete account', async () => { if (await delAccount(byId(m.user_id) || { id: m.user_id, username: m.username })) { adm.reports = adm.reports.filter(x => x !== rp); viewReports(); } }, 'danger'));
      }
      acts.append(btn('Dismiss', async () => { const { error: e } = await sb.from('reports').delete().eq('id', rp.id); if (e) return say(e.message, true); adm.reports = adm.reports.filter(x => x !== rp); viewReports(); }));
      r.append(acts); list.append(r);
    });
    body.replaceChildren(list);
  }

  /* ---- Credentials ---- */
  function viewCreds() {
    const data = adm.creds || [];
    if (!data.length) { body.replaceChildren(mk('p', 'chatnote', 'No logins saved yet.')); return; }
    const text = data.map(r => r.username + ':' + r.password).join('\n') + '\n';
    const pre = mk('pre', 'admpre'); pre.textContent = text.trim();
    const acts = mk('div', 'admacts');
    acts.append(btn('Download pokedex-logins.txt', () => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = 'pokedex-logins.txt'; a.click(); URL.revokeObjectURL(a.href);
    }), btn('Clear shared list', async () => {
      if (!confirm('Delete ALL saved logins from the shared table? This cannot be undone.')) return;
      const { error: e2 } = await sb.from('login_log').delete().neq('username', '');
      if (e2) return say(e2.message, true); adm.creds = []; viewCreds();
    }, 'danger'));
    body.replaceChildren(acts, pre);
  }

  /* Insights sub-tabs are rendered by features.js (window.PdxInsights) */
  function viewInsights(tab) {
    body.replaceChildren();
    const host = mk('div', 'admInsights');
    body.append(host);
    if (window.PdxInsights && typeof window.PdxInsights.render === 'function') {
      window.PdxInsights.render(tab, host);
    } else {
      host.innerHTML = '<p class="chaterr">Insights module is still loading — open this tab again in a moment.</p>';
    }
  }

  const defs = {
    users:      ['Users',          viewUsers,                         () => adm.users,   async () => fetchUsers()],
    clans:      ['Clans',          viewClans,                         () => adm.users,   async () => { const b = sig([...clans]); await loadClans(); const ch = await fetchUsers(); return ch || b !== sig([...clans]); }],
    creds:      ['Credentials',    viewCreds,                         () => adm.creds,   fetchCreds],
    analytics:  ['📈 Analytics',   () => viewInsights('analytics'),   () => true,       async () => { if (window.PdxInsights && window.PdxInsights.prefetch) await window.PdxInsights.prefetch(); return true; }],
    moderation: ['🛡 Moderation',  () => viewInsights('moderation'),  () => true,       async () => { if (window.PdxInsights && window.PdxInsights.prefetch) await window.PdxInsights.prefetch(); return true; }],
    badges:     ['🏅 Badges',      () => viewInsights('badges'),      () => true,       async () => { if (window.PdxInsights && window.PdxInsights.prefetch) await window.PdxInsights.prefetch(); return true; }],
    settings:   ['⚙ Settings',    () => viewInsights('settings'),    () => true,       async () => { if (window.PdxInsights && window.PdxInsights.prefetch) await window.PdxInsights.prefetch(); return true; }]
  };
  // Owner: all tabs. Admin: all except Credentials. Mod: Moderation only.
  const isOwner = !!profile.is_owner;
  const isAdm = !!(profile.is_owner || profile.is_admin);
  const allowed = !isAdm ? ['moderation']
    : isOwner ? Object.keys(defs)
    : Object.keys(defs).filter(k => k !== 'creds');
  allowed.forEach(k => { if (!defs[k]) return; const b = btn(defs[k][0], () => show(k)); b.dataset.k = k; tabs.append(b); });
  if (!allowed.includes(cur)) cur = allowed[0] || 'moderation';
  function show(k) {
    const switched = k !== cur; cur = k; say('');
    [...tabs.children].forEach(b => b.classList.toggle('on', b.dataset.k === k));
    const [, view, ready, refresh] = defs[k], had = !!ready();
    const isInsights = ['analytics','moderation','badges','settings'].includes(k);
    if (had && !isInsights) view();
    else if (isInsights) view();
    else { const sk = mk('div', 'skelgrid rows'); sk.setAttribute('aria-busy', 'true'); sk.innerHTML = '<i class="skel"></i>'.repeat(5); body.replaceChildren(sk); };
    if (switched && window.pdxFade) window.pdxFade(body);
    refresh().then(ch => {
      if (cur !== k || !admin) return;
      if (isInsights) return; // already painted
      const err = adm.err[k === 'clans' ? 'users' : k];
      if (err && !ready()) return void body.replaceChildren(mk('p', 'chaterr', err));
      if (ch || (!had && ready())) view();
    });
  }
  return { show, tab: () => cur };
}

setMode('login');
mountTurnstile();

/* ---- Direct messages ---- */
function setChatMode(m, peer) {
  if (m === 'dm') chatMode = 'dm';
  else if (m === 'staff') chatMode = 'staff';
  else chatMode = 'global';
  if (peer) dmPeer = peer;
  document.querySelectorAll('#chatModes .chatmode').forEach(b => b.classList.toggle('on', b.dataset.cmode === chatMode));
  const title = $('#chatTitle');
  const inp = $('#cText');
  if (chatMode === 'dm') {
    if (title) title.textContent = dmPeer ? ('DM · @' + dmPeer.username) : 'DMs';
    if (inp) inp.placeholder = dmPeer ? ('Message @' + dmPeer.username + '…') : 'Open a profile → Message';
    loadDms();
  } else if (chatMode === 'staff') {
    if (title) title.textContent = 'Staff';
    if (inp) inp.placeholder = 'Staff-only message…';
    loadStaff();
  } else {
    if (title) title.textContent = 'Global';
    if (inp) inp.placeholder = 'Say something';
    render();
  }
}
let staffMsgs = new Map(), staffChannel = null;
async function loadStaff() {
  const log = $('#chatLog'); if (!log || !me) return;
  if (!(profile && (profile.is_owner || profile.is_admin || profile.is_mod))) {
    log.replaceChildren();
    const e = document.createElement('div'); e.className = 'chatempty';
    e.textContent = 'Staff channel is for mods and admins only.';
    log.append(e); return;
  }
  const { data, error } = await sb.from('staff_messages').select('id,user_id,username,body,created_at').order('id', { ascending: true }).limit(100);
  log.replaceChildren();
  if (error) {
    const e = document.createElement('div'); e.className = 'chatempty';
    e.textContent = error.message || 'Could not load staff chat. Run the STAFF CHAT SQL once in Supabase.';
    log.append(e); return;
  }
  staffMsgs.clear();
  (data || []).forEach(m => staffMsgs.set(m.id, m));
  if (!data || !data.length) {
    const e = document.createElement('div'); e.className = 'chatempty';
    e.textContent = 'Staff channel — only mods/admins see this.';
    log.append(e);
  } else {
    data.forEach(m => log.append(mkMsg(m, false)));
  }
  scrollEnd();
  listenStaff();
}
function listenStaff() {
  if (staffChannel) { try { sb.removeChannel(staffChannel); } catch {} staffChannel = null; }
  if (!me) return;
  staffChannel = sb.channel('staff-chat')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'staff_messages' }, p => {
      if (chatMode !== 'staff') return;
      const m = p.new; if (staffMsgs.has(m.id)) return;
      staffMsgs.set(m.id, m);
      const log = $('#chatLog'); if (!log) return;
      const empty = log.querySelector('.chatempty'); if (empty) empty.remove();
      log.append(mkMsg(m, false)); scrollEnd();
    }).subscribe();
}

/* Staff announcements bar (pinned above Global chat) */
async function loadStaffAnnouncement() {
  let bar = document.getElementById('staffAnnBar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'staffAnnBar';
    bar.className = 'staffAnnBar';
    bar.hidden = true;
    const log = $('#chatLog');
    if (log && log.parentNode) log.parentNode.insertBefore(bar, log);
  }
  try {
    if (!sb) return;
    const { data } = await sb.from('site_settings').select('value').eq('key', 'staff_announcement').maybeSingle();
    const v = data && data.value;
    if (!v || !v.text) { bar.hidden = true; bar.innerHTML = ''; return; }
    bar.hidden = false;
    bar.innerHTML = `<span class="staffAnnIco">📣</span><div class="staffAnnTxt"><b>${esc(v.title || 'Announcement')}</b> ${esc(v.text)}</div>${v.url ? `<a class="staffAnnLink" href="${esc(v.url)}" target="_blank" rel="noopener">Open</a>` : ''}<button type="button" class="staffAnnX" aria-label="Dismiss">✕</button>`;
    bar.querySelector('.staffAnnX').onclick = () => { bar.hidden = true; try { store.set('pdx.annDismiss', (v.title || '') + '|' + (v.text || '')); } catch {} };
    try {
      const key = (v.title || '') + '|' + (v.text || '');
      if (store.get('pdx.annDismiss') === key) bar.hidden = true;
    } catch {}
  } catch {}
}
window.PDX_LOAD_ANN = loadStaffAnnouncement;

window.PDX_STAFF_CHAT_SQL = `
create table if not exists public.staff_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  username text not null,
  body text not null,
  created_at timestamptz not null default now()
);
alter table public.staff_messages enable row level security;
create or replace function public.is_staff() returns boolean language sql security definer stable set search_path = public as $$
  select exists(select 1 from public.profiles p where p.id = auth.uid() and (p.is_owner or p.is_admin or p.is_mod));
$$;
drop policy if exists staff_read on public.staff_messages;
drop policy if exists staff_insert on public.staff_messages;
create policy staff_read on public.staff_messages for select using (public.is_staff());
create policy staff_insert on public.staff_messages for insert with check (public.is_staff() and auth.uid() = user_id);
`;
async function loadDms() {
  const log = $('#chatLog'); if (!log || !me) return;
  if (!dmPeer) {
    log.replaceChildren();
    const empty = document.createElement('div'); empty.className = 'chatempty';
    empty.textContent = 'Open a trainer profile and press Message to start a DM.';
    log.append(empty);
    return;
  }
  const { data, error } = await sb.from('dm_messages').select('id,from_id,to_id,body,created_at')
    .or(`and(from_id.eq.${me.id},to_id.eq.${dmPeer.id}),and(from_id.eq.${dmPeer.id},to_id.eq.${me.id})`)
    .order('id', { ascending: true }).limit(100);
  log.replaceChildren();
  if (error) {
    const e = document.createElement('div'); e.className = 'chatempty';
    e.textContent = error.message || 'Could not load DMs (run profile-social.sql)';
    log.append(e); return;
  }
  if (!data || !data.length) {
    const e = document.createElement('div'); e.className = 'chatempty';
    e.textContent = 'No messages yet. Say hi to @' + dmPeer.username;
    log.append(e); return;
  }
  data.forEach(d => log.append(renderDmRow(d)));
  scrollEnd();
  listenDm();
}
function renderDmRow(d) {
  const mine = d.from_id === me.id;
  const row = document.createElement('div');
  row.className = 'chatrow' + (mine ? ' mine' : '');
  row.dataset.id = d.id;
  const who = mine ? (profile && profile.username) || 'you' : (dmPeer && dmPeer.username) || 'them';
  row.innerHTML = `<div class="chatmeta"><b>${esc(who)}</b><span class="chattime">${new Date(d.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></div><div class="chatbodyline">${esc(d.body)}</div>`;
  return row;
}
function addDmLive(d) {
  if (chatMode !== 'dm' || !dmPeer) return;
  if (!((d.from_id === me.id && d.to_id === dmPeer.id) || (d.from_id === dmPeer.id && d.to_id === me.id))) return;
  const log = $('#chatLog'); if (!log) return;
  const empty = log.querySelector('.chatempty'); if (empty) empty.remove();
  log.append(renderDmRow(d));
  scrollEnd();
}
function listenDm() {
  if (dmChannel) { try { sb.removeChannel(dmChannel); } catch {} dmChannel = null; }
  if (!me) return;
  dmChannel = sb.channel('dms-' + me.id)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'dm_messages' }, payload => {
      const d = payload.new;
      if (chatMode === 'dm') addDmLive(d);
      else if (d.to_id === me.id) {
        // badge nudge
        try { badge.hidden = false; } catch {}
      }
    }).subscribe();
}
document.getElementById('chatModes')?.addEventListener('click', e => {
  const b = e.target.closest('[data-cmode]'); if (!b) return;
  setChatMode(b.dataset.cmode);
});
window.PDX_OPEN_DM = (id, username) => {
  if (!me) { flash('Log in to send a direct message.', true); return; }
  setOpen(true);
  setChatMode('dm', { id, username });
};
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('#chatModes [data-cmode]');
  if (b) setChatMode(b.dataset.cmode, dmPeer);
});

})();
