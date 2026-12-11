/* confetti.js — Pokémon GO style falling event confetti */
(() => {
'use strict';
const BASE = (document.querySelector('script[src*="confetti.js"]')?.src || '').replace(/\/confetti\.js.*$/, '/') || './';
const ASSETS = [
  'confetti/tx_confetti_grass.png',
  'confetti/tx_confetti_jungle.png',
  'confetti/tx_confetti_ocean.png',
  'confetti/tx_confetti_plains_gofest2022.png',
  'confetti/tx_confetti_raid.png',
  'confetti/tx_confetti_rainforest_gofest2022.png',
  'confetti/tx_confetti_rocket_red.png',
  'confetti/tx_confetti_tundra_gofest2022.png',
  'confetti/tx_confetti_water.png',
  'confetti/tx_confetti_cave.png',
  'confetti/tx_confetti_city_gofest2022.png',
  'confetti/tx_confetti_desert.png',
  'confetti/tx_confetti_fire.png',
  'confetti/tx_confetti_friendship.png'
];

const PRESETS = {
  all: null,
  gofest: ['tx_confetti_city_gofest2022', 'tx_confetti_plains_gofest2022', 'tx_confetti_rainforest_gofest2022', 'tx_confetti_tundra_gofest2022', 'tx_confetti_grass', 'tx_confetti_water', 'tx_confetti_fire'],
  nature: ['tx_confetti_grass', 'tx_confetti_jungle', 'tx_confetti_rainforest_gofest2022', 'tx_confetti_plains_gofest2022', 'tx_confetti_tundra_gofest2022'],
  elemental: ['tx_confetti_fire', 'tx_confetti_water', 'tx_confetti_ocean', 'tx_confetti_tundra_gofest2022'],
  music: ['tx_confetti_ocean', 'tx_confetti_jungle', 'tx_confetti_desert', 'tx_confetti_cave'],
  rocket: ['tx_confetti_rocket_red', 'tx_confetti_raid'],
  friendship: ['tx_confetti_friendship', 'tx_confetti_raid', 'tx_confetti_plains_gofest2022'],
  raid: ['tx_confetti_raid', 'tx_confetti_fire', 'tx_confetti_rocket_red']
};

const images = [];
let loaded = false, loading = null;
let layer = null, raf = 0, parts = [], last = 0, running = false;
let density = 28; // particles on screen

function resolve(path) {
  try { return new URL(path, location.href).href; } catch { return path; }
}

function loadImages(list) {
  const urls = (list || ASSETS).map(p => resolve(p.includes('/') ? p : 'confetti/' + p + '.png'));
  return Promise.all(urls.map(src => new Promise(res => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = src;
  }))).then(arr => arr.filter(Boolean));
}

function ensureLayer() {
  if (layer && layer.isConnected) return layer;
  layer = document.createElement('div');
  layer.id = 'goConfetti';
  layer.className = 'goConfetti';
  layer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(layer);
  return layer;
}

function spawn(imgs) {
  if (!imgs.length) return null;
  const w = window.innerWidth, h = window.innerHeight;
  const im = imgs[(Math.random() * imgs.length) | 0];
  const size = 14 + Math.random() * 22; // px — GO-like small icons
  const el = document.createElement('img');
  el.src = im.src;
  el.alt = '';
  el.draggable = false;
  el.className = 'goConfettiPiece';
  const x = Math.random() * w;
  const y = -30 - Math.random() * h * 0.4;
  const rot = Math.random() * 360;
  const spin = (Math.random() * 80 - 40); // deg/s
  const drift = (Math.random() * 40 - 20); // px/s horizontal
  const fall = 35 + Math.random() * 55; // px/s
  const sway = 8 + Math.random() * 18;
  const phase = Math.random() * Math.PI * 2;
  el.style.width = size + 'px';
  el.style.height = size + 'px';
  el.style.opacity = String(0.75 + Math.random() * 0.25);
  layer.appendChild(el);
  return { el, x, y, rot, spin, drift, fall, sway, phase, size, born: performance.now() };
}

function tick(now) {
  if (!running) return;
  const dt = Math.min(0.05, (now - last) / 1000) || 0.016;
  last = now;
  const w = window.innerWidth, h = window.innerHeight;
  const keep = [];
  for (const p of parts) {
    p.y += p.fall * dt;
    p.x += p.drift * dt + Math.sin(now / 1000 + p.phase) * p.sway * dt;
    p.rot += p.spin * dt;
    if (p.y > h + 40 || p.x < -60 || p.x > w + 60) {
      p.el.remove();
      continue;
    }
    p.el.style.transform = `translate3d(${p.x}px,${p.y}px,0) rotate(${p.rot}deg)`;
    keep.push(p);
  }
  parts = keep;
  // top up
  while (parts.length < density && images.length) {
    const p = spawn(images);
    if (p) parts.push(p); else break;
  }
  raf = requestAnimationFrame(tick);
}

async function start(opts) {
  opts = opts || {};
  const preset = opts.preset || 'all';
  density = Math.max(8, Math.min(60, +opts.density || 28));
  const names = PRESETS[preset];
  const list = names
    ? names.map(n => 'confetti/' + n + '.png')
    : ASSETS;
  if (!loading) loading = loadImages(list).then(imgs => { images.length = 0; images.push(...imgs); loaded = true; return imgs; });
  else {
    // reload if preset changed
    loading = loadImages(list).then(imgs => { images.length = 0; images.push(...imgs); loaded = true; return imgs; });
  }
  const imgs = await loading;
  if (!imgs.length) return;
  ensureLayer();
  running = true;
  document.body.classList.add('confetti-on');
  last = performance.now();
  if (!raf) raf = requestAnimationFrame(tick);
}

function stop() {
  running = false;
  document.body.classList.remove('confetti-on');
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  parts.forEach(p => p.el.remove());
  parts = [];
  if (layer) { layer.remove(); layer = null; }
}

function burst(n) {
  n = Math.max(1, Math.min(40, n || 16));
  if (!images.length) {
    start().then(() => {
      for (let i = 0; i < n; i++) {
        const p = spawn(images);
        if (!p) continue;
        p.y = window.innerHeight * (0.2 + Math.random() * 0.3);
        p.x = window.innerWidth * (0.2 + Math.random() * 0.6);
        parts.push(p);
      }
    });
    return;
  }
  ensureLayer();
  if (!running) { running = true; last = performance.now(); raf = requestAnimationFrame(tick); document.body.classList.add('confetti-on'); }
  for (let i = 0; i < n; i++) {
    const p = spawn(images);
    if (!p) continue;
    p.y = window.innerHeight * (0.15 + Math.random() * 0.35);
    p.x = window.innerWidth * (0.15 + Math.random() * 0.7);
    parts.push(p);
  }
}

window.PDX_CONFETTI = {
  start, stop, burst,
  presets: Object.keys(PRESETS),
  isOn: () => running
};

// Auto from settings
function readSettings() {
  try {
    const j = JSON.parse(localStorage.getItem('pdx.more.settings') || '{}');
    return j && typeof j === 'object' ? j : {};
  } catch { return {}; }
}
function boot() {
  const s = readSettings();
  if (s.confetti) start({ preset: s.confettiPreset || 'all', density: s.confettiDensity || 28 });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
})();
