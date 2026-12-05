/**
 * Site-wide background image for GO Pokédex Tracker.
 * Admin sets URL in Insights → Settings; stored in site_settings key "background".
 * Applies a fixed cover image with a dark overlay so UI stays readable.
 */
(function () {
  'use strict';

  const SETTING_KEY = 'background';
  const CACHE_KEY = 'pdx.bg.site';
  const DEFAULT_URL = ''; // empty = theme solid / CSS default

  function readCache() {
    try {
      const v = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (v && typeof v.url === 'string') return { url: v.url, overlay: clampOverlay(v.overlay) };
    } catch {}
    return { url: DEFAULT_URL, overlay: 0.55 };
  }
  function writeCache(cfg) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(cfg)); } catch {}
  }
  function clampOverlay(n) {
    const x = Number(n);
    if (!isFinite(x)) return 0.55;
    return Math.max(0, Math.min(0.95, x));
  }

  let cfg = readCache();
  let styleEl = null;

  function ensureStyle() {
    if (styleEl && styleEl.isConnected) return styleEl;
    styleEl = document.getElementById('pdxBgCSS');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'pdxBgCSS';
      document.head.appendChild(styleEl);
    }
    return styleEl;
  }

  function apply(cfgIn, { fromServer } = {}) {
    cfg = {
      url: (cfgIn && typeof cfgIn.url === 'string') ? cfgIn.url.trim() : '',
      overlay: clampOverlay(cfgIn && cfgIn.overlay)
    };
    writeCache(cfg);

    const el = ensureStyle();
    // Remove previous video layers if any
    ['pdxBgVideo','pdxBgVideoB'].forEach(id => { const n = document.getElementById(id); if (n) n.remove(); });
    { const L = document.getElementById('pdxBgImg'); if (L && (!cfg.url || /\.(mp4|webm|ogg)(\?|$)/i.test(cfg.url))) L.remove(); }

    if (!cfg.url) {
      el.textContent = '';
    } else {
      const o = cfg.overlay;
      const url = cfg.url;
      const isVideo = /\.(mp4|webm|ogg)(\?|$)/i.test(url) || /^data:video\//i.test(url);
      if (isVideo) {
        el.textContent = `
          body {
            background: #0a0a0f !important;
          }
          body::before {
            content: "";
            position: fixed;
            inset: 0;
            z-index: -1;
            pointer-events: none;
            background: rgba(10, 10, 15, ${o}) !important;
          }
          #pdxBgVideo, #pdxBgVideoB {
            position: fixed;
            inset: 0;
            width: 100%;
            height: 100%;
            object-fit: cover;
            z-index: -2;
            pointer-events: none;
            background: #0a0a0f;
          }
        `;

        // Seamless loop: dual buffer. Never drop opacity on the active frame until the
        // standby has actually painted, so there is no flash of the page background.
        const makeVid = (id) => {
          const v = document.createElement('video');
          v.id = id;
          v.src = url;
          v.muted = true;
          v.playsInline = true;
          v.preload = 'auto';
          v.setAttribute('aria-hidden', 'true');
          v.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;object-fit:cover;z-index:-2;pointer-events:none;opacity:0;transition:opacity .6s linear;background:#0a0a0f';
          return v;
        };
        const v1 = makeVid('pdxBgVideo');
        const v2 = makeVid('pdxBgVideoB');
        v1.style.opacity = '1';
        document.body.prepend(v2);
        document.body.prepend(v1);
        let active = v1, standby = v2, switching = false;
        const FADE_LEAD = 0.85;
        const doSwitch = () => {
          if (switching) return;
          switching = true;
          const from = active, to = standby;
          const startTo = () => {
            to.style.opacity = '1';
            // Keep `from` visible underneath until fade finishes
            setTimeout(() => {
              from.style.opacity = '0';
              try { from.pause(); } catch {}
              active = to; standby = from; switching = false;
            }, 620);
          };
          try { to.pause(); } catch {}
          try { to.currentTime = 0; } catch {}
          const onReady = () => {
            to.removeEventListener('playing', onReady);
            to.removeEventListener('loadeddata', onReady);
            startTo();
          };
          to.addEventListener('playing', onReady, { once: true });
          to.addEventListener('loadeddata', onReady, { once: true });
          const p = to.play();
          if (p && p.then) p.then(() => {}).catch(() => { switching = false; });
          // Fallback if events never fire
          setTimeout(() => { if (switching && active === from) onReady(); }, 400);
        };
        const onTime = (ev) => {
          const v = ev.target;
          if (v !== active || switching) return;
          if (!v.duration || !isFinite(v.duration) || v.duration < 1.5) return;
          if (v.currentTime >= v.duration - FADE_LEAD) doSwitch();
        };
        v1.addEventListener('timeupdate', onTime);
        v2.addEventListener('timeupdate', onTime);
        // Hard fallback if ended fires first
        v1.addEventListener('ended', () => { if (active === v1) doSwitch(); });
        v2.addEventListener('ended', () => { if (active === v2) doSwitch(); });
        v1.loop = false; v2.loop = false;
        v1.play().catch(() => {}); } });
        v2.addEventListener('ended', () => { if (active === v2 && !switching) { v2.currentTime = 0; v2.play().catch(() => {}); } });
        v1.play().catch(() => {});
      } else {
        const safeUrl = url.replace(/\\/g, '\\\\').replace(/"/g, '%22').replace(/'/g, '%27');
        el.textContent = `
          body { background: #0a0a0f !important; }
          body::before { background: transparent !important; }
          #pdxBgImg {
            position: fixed; inset: 0; z-index: -2; pointer-events: none;
            background:
              linear-gradient(rgba(10, 10, 15, ${o}), rgba(10, 10, 15, ${o})),
              url("${safeUrl}") center top / cover no-repeat;
            transform: translateZ(0); will-change: transform;
          }
        `;
        let layer = document.getElementById('pdxBgImg');
        if (!layer) { layer = document.createElement('div'); layer.id = 'pdxBgImg'; layer.setAttribute('aria-hidden', 'true'); document.body.prepend(layer); }
      }
    }

    try {
      window.dispatchEvent(new CustomEvent('pdx:background', { detail: { ...cfg } }));
    } catch {}

    if (!fromServer) saveToServer(cfg);
  }

  async function loadFromServer() {
    const client = window.PDX_SB;
    if (!client) return;
    try {
      const { data, error } = await client.from('site_settings').select('value').eq('key', SETTING_KEY).maybeSingle();
      if (error || !data || !data.value) return;
      const next = {
        url: typeof data.value.url === 'string' ? data.value.url : '',
        overlay: clampOverlay(data.value.overlay)
      };
      if (next.url !== cfg.url || next.overlay !== cfg.overlay) apply(next, { fromServer: true });
    } catch {}
  }

  async function saveToServer(c) {
    const client = window.PDX_SB;
    if (!client) return;
    try {
      await client.from('site_settings').upsert({
        key: SETTING_KEY,
        value: { url: c.url || '', overlay: clampOverlay(c.overlay) },
        updated_at: new Date().toISOString()
      });
    } catch {}
  }

  function listenRealtime() {
    const client = window.PDX_SB;
    if (!client || window.__pdxBgChan) return;
    try {
      window.__pdxBgChan = client
        .channel('background-live')
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'site_settings',
          filter: 'key=eq.' + SETTING_KEY
        }, payload => {
          const v = payload.new && payload.new.value;
          if (!v) return;
          apply({
            url: typeof v.url === 'string' ? v.url : '',
            overlay: clampOverlay(v.overlay)
          }, { fromServer: true });
        })
        .subscribe();
    } catch {}
  }

  window.PdxBackground = {
    set(cfg) { apply(cfg); },
    applyFromServer(cfg) { apply(cfg, { fromServer: true }); },
    get: () => ({ ...cfg }),
    reload: loadFromServer
  };

  function boot() {
    // Apply cached immediately so first paint is correct
    apply(cfg, { fromServer: true });

    const tryLoad = () => {
      if (window.PDX_SB) {
        loadFromServer().then(() => listenRealtime());
        return true;
      }
      return false;
    };
    if (!tryLoad()) {
      let n = 0;
      const t = setInterval(() => {
        if (tryLoad() || ++n > 40) clearInterval(t);
      }, 250);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
