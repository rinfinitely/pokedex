/* profile-url.js — clean profile URLs: pokedex.world/{username}  (old /u/{username} links still work and are rewritten to the clean form).
   Loaded before everything else. Any single-segment path that isn't a page, folder or file is treated as a username. */
(function () {
  'use strict';
  const RESERVED = new Set(('u clan api ext-pgp sprites backgrounds lang regions index offline sw config i18n data app dex pokedex trade dashboard matches list list-generator community codes suggestions social badges shop casino insights admin ' +
    'friends friend-codes profile profiles user users me settings login logout signin signout signup register account auth oauth callback reset password verify ' +
    'staff mod mods moderator moderators owner owners root system support help about faq terms privacy tos contact report reports donate support-us discord ' +
    'chat dm dms inbox notifications leaderboard leaderboards clans events news blog forum forums search explore home static assets public cdn img images css js fonts ' +
    'favicon robots sitemap manifest webmanifest null undefined true false test dev demo 404 500 error status health ping anonymous guest everyone here').split(/\s+/));
  const reserve = list => { (list || []).forEach(x => { x = String(x || '').replace(/^\/+|\/+$/g, '').toLowerCase(); if (x) RESERVED.add(x); }); };
  const isReserved = n => RESERVED.has(String(n || '').toLowerCase());
  const norm = p => String(p || '/').replace(/\/+$/, '') || '/';
  function nameFromPath(path) {
    path = norm(path); let m;
    if ((m = /^\/u\/([^\/?#]+)$/.exec(path))) { try { return decodeURIComponent(m[1]); } catch { return null; } }   // legacy
    if ((m = /^\/([^\/?#.]+)$/.exec(path))) { let n; try { n = decodeURIComponent(m[1]); } catch { return null; } return isReserved(n) ? null : n; }
    return null;
  }
  const url = name => {
    name = String(name == null ? '' : name);
    return (name.includes('.') || isReserved(name) ? '/u/' : '/') + encodeURIComponent(name);   // dots / reserved words keep the legacy form so they still resolve
  };
  window.PDXU = { reserve, isReserved, nameFromPath, isProfilePath: p => !!nameFromPath(p), url, RESERVED };
})();
/* Every tab is automatically reserved too (the router in app.js registers its own paths, and any [data-view] button is picked up here),
   so a username can never take over a tab URL like /shop, /matches or /casino — even tabs added in the future. */
document.addEventListener('DOMContentLoaded', () => PDXU.reserve([...document.querySelectorAll('[data-view]')].map(b => b.dataset.view)));
