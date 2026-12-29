/* casino.js — PokéCoin arcade casino tab (before Admin). Coins live in this browser (localStorage); nothing here touches your dex or the shop.
   Wins pay 2× (slots use their own payout table) the bet (bet 10 → get 20 back). Ties in Rock Paper Scissors return the bet. */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const root = () => $('#casinoView');
const KEY = 'pdx.casino.v1';
const rnd = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };   // uniform int 0..n-1
const fmt = n => Math.round(n).toLocaleString();
const dayKey = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const START = 100, WIN = 2, MAX_COINS = 9999999;   // balance cap
const COIN = '<i class="czCoin sm"></i>';
let S = load(), game = 'lobby', busy = false, tickT = 0;
/* A bet is taken off the balance when placed. If the page was closed/reloaded before the spin finished, give that stake back. */
S.coins = Math.min(MAX_COINS, Math.max(0, S.coins));
if (S.pending > 0) { S.coins = Math.min(MAX_COINS, S.coins + S.pending); S.pending = 0; S.dirty = true; save(); }
const sb = () => window.PDX_SB || window.__pdxSb || null, me = () => window.PDX_USER || null;
let LB = null, lbErr = '', lbLoading = false, pushT = 0, pulledFor = '';

function load() {
  let s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
  return Object.assign({ coins: START, last: '', streak: 0, best: 0, peak: START, played: 0, won: 0, wagered: 0, bigWin: 0, daily: 0, mute: false, savers: 0, pending: 0, dirty: false }, s);
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }
function setCoins(n, flash) {
  const old = S.coins; S.coins = Math.min(MAX_COINS, Math.max(0, Math.round(n))); if (S.coins > S.peak) S.peak = S.coins; if (S.coins !== old) S.dirty = true; save(); if (S.coins !== old) queuePush();
  const b = $('#czBal'); if (b) { $('#czBalN').textContent = fmt(S.coins); if (flash && S.coins !== old) { b.classList.remove('up', 'down'); void b.offsetWidth; b.classList.add(S.coins > old ? 'up' : 'down'); } }
}
/* The bet is taken off your balance the moment you place it (readBet). settle() then pays back stake × multiplier:
   mult 0 = lost (nothing back), 1 = refund (tie), 2 = win (bet + winnings back). Returns the net gain/loss. */
function settle(bet, mult) {
  const payout = Math.floor(bet * mult), net = payout - bet; S.pending = 0;
  S.played++; S.wagered += bet; if (net > 0) { S.won++; if (net > S.bigWin) S.bigWin = net; }
  if (payout > 0) setCoins(S.coins + payout, true); else save();
  sfx(net > 0 ? 'win' : net < 0 ? 'lose' : 'tie'); if (net > 0) rain(Math.min(36, 12 + Math.floor(net / 10)));
  return net;
}
function readBet() {
  const v = Math.floor(+$('#czBet').value || 0);
  if (v < 1) { msg('Enter a bet of at least 1!', 'lose'); return 0; }
  if (v > S.coins) { msg('Not enough PokéCoins!', 'lose'); sfx('lose'); return 0; }
  S.pending = v; setCoins(S.coins - v, true);   // stake is deducted immediately (and remembered until the spin settles)
  return v;
}
function msg(t, cls) { const m = $('#czMsg'); if (m) { m.textContent = t; m.className = 'czMsg ' + (cls || ''); } }
const resultMsg = (net, bet, extra = '') => net > 0 ? msg(`${extra} YOU WIN ${fmt(bet * WIN)}!  (+${fmt(net)})`, 'win') : net === 0 ? msg(`${extra} BET RETURNED`, 'tie') : msg(`${extra} YOU LOST ${fmt(bet)}`, 'lose');
const wait = ms => new Promise(r => setTimeout(r, ms));
const betRow = () => `<div class="czRow c"><div class="czBet">${COIN}<input id="czBet" type="number" min="1" step="1" value="${Math.min(10, Math.max(1, S.coins))}"></div>
  <button class="czQuick" data-q="min">MIN</button><button class="czQuick" data-q="half">½</button><button class="czQuick" data-q="dbl">2×</button><button class="czQuick" data-q="max">MAX</button></div>`;

/* ---------- sound (tiny WebAudio blips) ---------- */
let AC = null;
function sfx(kind) {
  if (S.mute) return; try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const seq = { win: [523, 659, 784, 1047], lose: [220, 165], tie: [440, 440], tick: [900], pop: [300, 700] }[kind] || [440];
    seq.forEach((f, i) => { const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + i * .09; o.type = kind === 'lose' ? 'sawtooth' : 'square'; o.frequency.value = f; g.gain.setValueAtTime(.05, t); g.gain.exponentialRampToValueAtTime(.001, t + .12); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + .13); });
  } catch {}
}
function rain(n) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return; const el = document.createElement('div'); el.className = 'czRain';
  for (let i = 0; i < n; i++) { const c = document.createElement('i'); c.style.left = rnd(100) + 'vw'; c.style.animationDuration = (1.2 + rnd(150) / 100) + 's'; c.style.animationDelay = (rnd(60) / 100) + 's'; el.appendChild(c); }
  document.body.appendChild(el); setTimeout(() => el.remove(), 3200);
}

/* ---------- games ---------- */
const GAMES = {
  dice: { name: 'DICE ROLL', e: '🎲', c: '#4c7dff', desc: 'Lower or higher? Win 2×', view: viewDice },
  wheel: { name: 'SPIN THE WHEEL', e: '🎡', c: '#9bd12a', desc: 'Land on a win slice', view: viewWheel },
  slots: { name: 'SLOT MACHINE', e: '🎰', c: '#ff7a3d', desc: 'Fruit payouts up to ×500', view: viewSlots },
  rps: { name: 'ROCK PAPER SCISSORS', e: '✂️', c: '#ff4d6d', desc: 'Beat the computer', view: viewRps },
  range: { name: 'RANGE ROULETTE', e: '🎱', c: '#7b6cff', desc: 'Slide your lucky range', view: viewRange },
};
const msLeft = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n; };
const clock = () => { const s = Math.floor(msLeft() / 1000); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(x => String(x).padStart(2, '0')).join(':'); };
const canClaim = () => S.last !== dayKey();
const dailyLabel = () => canClaim() ? 'CLAIM NOW!' : 'NEXT IN ' + clock();

/* Daily reward: random PokéCoin amount, boosted by a streak */
const DAILY = [[1000, 3], [100, 10], [50, 15], [20, 20], [10, 52]];
const streakMult = s => Math.min(2, 1 + 0.1 * s);
function viewDaily() {
  const ok = canClaim(), cont = S.last === dayKey(new Date(Date.now() - 864e5)), nextStreak = ok ? (cont ? S.streak : 0) + 1 : S.streak;
  return `<h3>🎈 DAILY REWARD</h3><p class="sub">Pop a balloon for a random amount of PokéCoins — once a day. Claim on back-to-back days to grow a streak bonus (+0.1× per day, max 2×).</p>
  <div class="czStat"><div><small>Streak</small><b>${S.streak}</b></div><div><small>Bonus</small><b>${streakMult(nextStreak - 1).toFixed(1)}×</b></div><div><small>Claimed</small><b>${S.daily}</b></div><div><small>${ok ? 'Status' : 'Next reward in'}</small><b class="czCount" id="czCount">${ok ? 'READY' : clock()}</b></div></div>
  <div class="czBalloons" id="czBalloons">${['#ff5d73', '#35e8ff', '#ffd45e', '#7bf0a0'].map(c => `<button class="czBalloon" style="background:${c}" ${ok ? '' : 'disabled'} aria-label="Pop balloon">pop</button>`).join('')}</div>
  <div class="czMsg ${ok ? '' : 'tie'}" id="czMsg">${ok ? 'PICK A BALLOON!' : 'ALREADY CLAIMED TODAY'}</div>
  <table class="czTbl"><tr><th>REWARD</th><th>CHANCE</th></tr>${DAILY.map(([c, p]) => `<tr><td>${COIN} ${fmt(c)}</td><td>${p}%</td></tr>`).join('')}</table>`;
}
function wireDaily() {
  $('#czBalloons').addEventListener('click', e => {
    const b = e.target.closest('.czBalloon'); if (!b || b.disabled || busy || !canClaim()) return; busy = true; sfx('pop');
    let r = rnd(100), base = 10; for (const [c, p] of DAILY) { if (r < p) { base = c; break; } r -= p; }
    let cont = S.last === dayKey(new Date(Date.now() - 864e5)), saved = false;
    if (!cont && S.savers > 0 && S.streak > 0 && S.last === dayKey(new Date(Date.now() - 2 * 864e5))) { S.savers--; cont = true; saved = true; }   // Streak Saver from the shop
    S.streak = cont ? S.streak + 1 : 1; if (S.streak > S.best) S.best = S.streak;
    const mult = streakMult(S.streak - 1), amt = Math.round(base * mult); S.last = dayKey(); S.daily++; b.classList.add('pop');
    setTimeout(() => { setCoins(S.coins + amt, true); sfx('win'); rain(base >= 100 ? 40 : 16); render(); msg(`YOU GOT ${fmt(amt)} POKÉCOINS!${saved ? '  (STREAK SAVED!)' : ''}${mult > 1 ? `  (${base} × ${mult.toFixed(1)} STREAK)` : ''}`, 'win'); busy = false; }, 380);
  });
}

const PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
const dieHtml = n => `<div class="czDie" id="czDie">${[...Array(9)].map((_, i) => `<i class="${PIPS[n].includes(i) ? 'on' : ''}"></i>`).join('')}</div>`;
const setDie = n => { const d = $('#czDie'); d.querySelectorAll('i').forEach((p, i) => p.classList.toggle('on', PIPS[n].includes(i))); };
function viewDice() {
  return `<h3>🎲 DICE ROLL</h3><p class="sub">Guess if the die lands lower (1–3) or higher (4–6). A win pays 2× your bet.</p>${betRow()}
  <div class="czStage">${dieHtml(0)}</div>
  <div class="czRow c"><button class="czBtn blue" data-dice="lo">▼ LOWER 1–3</button><button class="czBtn pink" data-dice="hi">▲ HIGHER 4–6</button></div><div class="czMsg" id="czMsg"></div>`;
}
async function playDice(side) {
  if (busy) return; const bet = readBet(); if (!bet) return; busy = true; const d = $('#czDie'); d.classList.remove('win'); d.classList.add('spin');
  for (let i = 0; i < 9; i++) { setDie(rnd(6) + 1); sfx('tick'); await wait(75); }
  const n = rnd(6) + 1; d.classList.remove('spin'); setDie(n); const win = side === 'lo' ? n <= 3 : n >= 4; if (win) d.classList.add('win');
  resultMsg(settle(bet, win ? WIN : 0), bet, `ROLLED ${n}.`); busy = false;
}

/* wheel: 10 slices, 5 win / 5 lose */
const SLICES = [['LOSE', '#e5484d', 0], ['WIN', '#ffd23f', 1], ['LOSE', '#e5484d', 0], ['WIN', '#3e8bff', 1], ['LOSE', '#e5484d', 0], ['WIN', '#3dd68c', 1], ['LOSE', '#e5484d', 0], ['WIN', '#ffd23f', 1], ['LOSE', '#e5484d', 0], ['WIN', '#3e8bff', 1]];
function viewWheel() {
  const n = SLICES.length, seg = 360 / n, grad = SLICES.map((s, k) => `${s[1]} ${k * seg}deg ${(k + 1) * seg}deg`).join(',');
  const labels = SLICES.map((s, k) => `<span style="transform:rotate(${k * seg + seg / 2 - 90}deg) translate(62px,-5px)">${s[2] ? 'WIN 2×' : 'LOSE'}</span>`).join('');
  return `<h3>🎡 SPIN THE WHEEL</h3><p class="sub">Land on a coloured WIN slice to double your bet. Red slices lose.</p>${betRow()}
  <div class="czStage"><div class="czWrap"><div class="ring"></div><div class="czPtr"></div><div class="czWheel" id="czWheel" style="background:conic-gradient(${grad})">${labels}</div><div class="czHub"></div></div></div>
  <div class="czRow c"><button class="czBtn gold" id="czSpin">SPIN!</button></div><div class="czMsg" id="czMsg"></div>`;
}
let wheelRot = 0;
async function playWheel() {
  if (busy) return; const bet = readBet(); if (!bet) return; busy = true; const n = SLICES.length, seg = 360 / n, k = rnd(n), jitter = (rnd(70) - 35) / 100 * seg;
  wheelRot = Math.ceil(wheelRot / 360) * 360 + 360 * 6 + (360 - (k * seg + seg / 2)) + jitter;
  $('#czWheel').style.transform = `rotate(${wheelRot}deg)`; for (let i = 0; i < 22; i++) { sfx('tick'); await wait(100 + i * 8); }
  await wait(200); const s = SLICES[k]; resultMsg(settle(bet, s[2] ? WIN : 0), bet, s[2] ? 'WIN SLICE!' : 'RED SLICE.'); busy = false;
}

/* Slot machine — payout table (total return as a multiple of the bet):
   any 🍒 ×2 · two 🍓 ×4 (both stack: 🍒+🍓🍓 ×6) · 🍋🍋🍋 ×6 · 🍇×3 ×12 · 🍌×3 ×20 · 🍉×3 ×40 · 🍍×3 ×75 · ⭐×3 ×200 · 💎×3 ×500.  Best matching line pays. (~95% return to player) */
const SYM = [['🍒', 6], ['🍓', 6], ['🍋', 14], ['🍇', 12], ['🍌', 10], ['🍉', 8], ['🍍', 4], ['⭐', 2], ['💎', 1]];   // [symbol, weight]
const TRIPLE = { '🍋': 6, '🍇': 12, '🍌': 20, '🍉': 40, '🍍': 75, '⭐': 200, '💎': 500 };
/* Slot odds live in SW (symbol -> weight). Defaults come from SYM; the owner's userscript (or the console) can override them
   through PDX_CASINO.slots — overrides are saved in this browser only (localStorage "pdx.casino.odds"). */
const DEF_W = Object.fromEntries(SYM.map(([s, w]) => [s, w]));
const cleanW = o => { const w = { ...DEF_W }; for (const k of Object.keys(DEF_W)) if (o && Number.isFinite(+o[k])) w[k] = Math.max(0, Math.min(1000, Math.round(+o[k]))); return Object.values(w).some(x => x > 0) ? w : { ...DEF_W }; };
let SW = (() => { try { return cleanW(JSON.parse(localStorage.getItem('pdx.casino.odds') || 'null')); } catch { return { ...DEF_W }; } })();
const slotPick = () => { let t = Object.values(SW).reduce((a, b) => a + b, 0), r = rnd(t); for (const [s, w] of Object.entries(SW)) { if (r < w) return s; r -= w; } return '🍒'; };
function slotPay(r) {   // returns [multiplier, label, symbols that won]
  const ch = r.filter(x => x === '🍒').length, st = r.filter(x => x === '🍓').length;
  const line = (st >= 2 ? 4 : 0) + (ch >= 1 ? 2 : 0);   // cherry and strawberry-pair lines stack: 🍒 + 🍓🍓 = ×6
  const lineWhy = st >= 2 && ch >= 1 ? 'CHERRY + STRAWBERRIES!' : st >= 2 ? 'STRAWBERRY PAIR!' : 'CHERRY!';
  const tri = r[0] === r[1] && r[1] === r[2] && TRIPLE[r[0]] ? TRIPLE[r[0]] : 0;
  if (tri > line) return [tri, 'TRIPLE ' + r[0] + '!', [r[0]]];
  return line ? [line, lineWhy, [...(ch ? ['🍒'] : []), ...(st >= 2 ? ['🍓'] : [])]] : [0, '', []];
}
function slotStats(w) {   // exact return-to-player and hit rate for a weight table
  w = cleanW(w); const sy = Object.keys(w), tot = Object.values(w).reduce((a, b) => a + b, 0); let rtp = 0, hit = 0;
  for (const a of sy) for (const b of sy) for (const d of sy) { const p = w[a] * w[b] * w[d] / tot ** 3, m = slotPay([a, b, d])[0]; rtp += p * m; if (m) hit += p; }
  return { rtp, hit };
}
const PAYTABLE = [[['🍒'], 2], [['🍓', '🍓'], 4], [['🍒', '🍓', '🍓'], 6], [['🍋', '🍋', '🍋'], 6], [['🍇', '🍇', '🍇'], 12], [['🍌', '🍌', '🍌'], 20], [['🍉', '🍉', '🍉'], 40], [['🍍', '🍍', '🍍'], 75], [['⭐', '⭐', '⭐'], 200], [['💎', '💎', '💎'], 500]];
function viewSlots() {
  return `<h3>🎰 SLOT MACHINE</h3><p class="sub">Line up fruit for big multipliers — the best matching line pays.</p>${betRow()}
  <div class="czStage"><div class="czReels">${[0, 1, 2].map(i => `<div class="czReel" id="r${i}"><span>❔</span></div>`).join('')}</div></div>
  <div class="czRow c"><button class="czBtn gold" id="czSpin">SPIN THE SLOTS</button></div><div class="czMsg" id="czMsg"></div>
  <div class="czPay"><div class="czPayH"><b>PAYOUT TABLE</b><button class="czQuick" id="czPayBtn">HIDE</button></div><div id="czPayBody">${PAYTABLE.map(([s, m]) => `<div class="czPayR"><span>${s.join(' ')}</span><em>×${m}</em></div>`).join('')}</div></div>`;
}
async function playSlots() {
  if (busy) return; const bet = readBet(); if (!bet) return; busy = true; const r = [slotPick(), slotPick(), slotPick()], reels = [0, 1, 2].map(i => $('#r' + i));
  reels.forEach(x => { x.classList.remove('win'); x.classList.add('spin'); });
  for (let i = 0; i < 3; i++) { for (let t = 0; t < 8 + i * 4; t++) { for (let j = i; j < 3; j++) reels[j].firstChild.textContent = SYM[rnd(SYM.length)][0]; sfx('tick'); await wait(75); } reels[i].classList.remove('spin'); reels[i].firstChild.textContent = r[i]; sfx('pop'); }
  const [m, why, wins] = slotPay(r);
  if (m) reels.forEach((x, i) => { if (wins.includes(r[i])) x.classList.add('win'); });
  const net = settle(bet, m); net > 0 ? msg(`${why} ×${m} — YOU WIN ${fmt(bet * m)}!  (+${fmt(net)})`, 'win') : msg('NO WIN. YOU LOST ' + fmt(bet), 'lose'); busy = false;
}

const RPS = [['ROCK', '🪨'], ['PAPER', '📄'], ['SCISSORS', '✂️']];
function viewRps() {
  return `<h3>✂️ ROCK PAPER SCISSORS</h3><p class="sub">Beat the computer to win 2× your bet. A tie gives your bet back.</p>${betRow()}
  <div class="czStage"><div class="czWho">YOU<div class="czBox" id="czYou">?</div></div><div class="czWho" style="font-size:16px">VS</div><div class="czWho">COMPUTER<div class="czBox" id="czCpu">?</div></div></div>
  <div class="czRow c">${RPS.map((r, i) => `<button class="czBtn blue" data-rps="${i}">${r[1]} ${r[0]}</button>`).join('')}</div><div class="czMsg" id="czMsg"></div>`;
}
async function playRps(i) {
  if (busy) return; const bet = readBet(); if (!bet) return; busy = true; const c = rnd(3), cpu = $('#czCpu'), you = $('#czYou'); you.className = cpu.className = 'czBox'; you.textContent = RPS[i][1]; cpu.classList.add('spin');
  for (let k = 0; k < 9; k++) { cpu.textContent = RPS[rnd(3)][1]; sfx('tick'); await wait(80); } cpu.classList.remove('spin'); cpu.textContent = RPS[c][1];
  const res = i === c ? 'tie' : (i - c + 3) % 3 === 1 ? 'win' : 'lose'; you.classList.add(res === 'win' ? 'win' : res === 'lose' ? 'lose' : ''); cpu.classList.add(res === 'lose' ? 'win' : res === 'win' ? 'lose' : '');
  resultMsg(settle(bet, res === 'win' ? WIN : res === 'tie' ? 1 : 0), bet, res === 'tie' ? 'TIE.' : res === 'win' ? 'YOU BEAT IT!' : 'COMPUTER WINS.'); busy = false;
}

/* range roulette: the wheel picks 1–50; your window is 20 numbers wide (40% chance) */
const RMAX = 50, RW = 20; let rangeLo = 1;
const rangeNums = hit => [...Array(RMAX)].map((_, i) => { const n = i + 1, inr = n >= rangeLo && n < rangeLo + RW; return `<i class="${inr ? 'in' : ''}${hit === n ? ' hit' + (inr ? '' : ' out') : ''}"></i>`; }).join('');
function viewRange() {
  return `<h3>🎱 RANGE ROULETTE</h3><p class="sub">The roulette picks a number from 1–${RMAX}. Slide your ${RW}-number window — if it lands inside, you win 2× your bet.</p>
  <div class="czRow c"><b id="czRL" style="font-family:var(--cz-px);font-size:12px;color:#ff3df2">RANGE ${rangeLo} – ${rangeLo + RW - 1}</b></div>
  <div class="czRow c"><input class="czRange" id="czLo" type="range" min="1" max="${RMAX - RW + 1}" value="${rangeLo}"></div><div class="czNums" id="czNums">${rangeNums(0)}</div>${betRow()}
  <div class="czStage" style="min-height:120px"><div class="czBox" id="czRes">?</div></div>
  <div class="czRow c"><button class="czBtn gold" id="czSpin">SPIN THE ROULETTE</button></div><div class="czMsg" id="czMsg"></div>`;
}
function syncRange() { rangeLo = +$('#czLo').value; $('#czRL').textContent = `RANGE ${rangeLo} – ${rangeLo + RW - 1}`; $('#czNums').innerHTML = rangeNums(0); }
async function playRange() {
  if (busy) return; const bet = readBet(); if (!bet) return; busy = true; const b = $('#czRes'); b.className = 'czBox spin';
  for (let k = 0; k < 12; k++) { b.textContent = rnd(RMAX) + 1; sfx('tick'); await wait(70); } const n = rnd(RMAX) + 1; const win = n >= rangeLo && n < rangeLo + RW; b.textContent = n; b.className = 'czBox ' + (win ? 'win' : 'lose'); $('#czNums').innerHTML = rangeNums(n);
  resultMsg(settle(bet, win ? WIN : 0), bet, `LANDED ON ${n}.`); busy = false;
}

function viewFame() {
  const wr = S.played ? Math.round(S.won / S.played * 100) : 0;
  return `<h3>🏆 HALL OF FAME</h3><div class="czStat"><div><small>Balance</small><b>${fmt(S.coins)}</b></div><div><small>Peak balance</small><b>${fmt(S.peak)}</b></div><div><small>Biggest win</small><b>${fmt(S.bigWin)}</b></div>
  <div><small>Bets played</small><b>${fmt(S.played)}</b></div><div><small>Win rate</small><b>${wr}%</b></div><div><small>Total wagered</small><b>${fmt(S.wagered)}</b></div><div><small>Best daily streak</small><b>${S.best}</b></div></div>
  <div class="czRow c"><button class="czBtn red" id="czReset">RESET MY CASINO</button></div>`;
}


/* ---------- leaderboard (shared via Supabase table casino_coins — see casino.sql) ---------- */
const lbSetupMsg = e => /casino_coins|does not exist|schema cache|42P01|PGRST205/i.test((e && (e.message + ' ' + e.code)) || '') ? 'Leaderboard isn’t set up yet (run casino.sql in Supabase).' : 'Couldn’t load the leaderboard right now.';
function queuePush() { clearTimeout(pushT); pushT = setTimeout(push, 1500); }
let lastSync = { ok: null, error: '' };
async function push() {
  const c = sb(), u = me(); if (!c || !u) { lastSync = { ok: false, error: 'Not logged in — coins are saved in this browser only.' }; return lastSync; }
  const sent = S.coins;
  try { const { error } = await c.from('casino_coins').upsert({ user_id: u.id, username: u.username || 'trainer', coins: Math.min(MAX_COINS, sent + (S.pending || 0)), updated_at: new Date().toISOString() }, { onConflict: 'user_id' }); if (error) throw error; if (S.coins === sent) { S.dirty = false; save(); } lastSync = { ok: true, error: '' }; }
  catch (e) { lbErr = lbSetupMsg(e); lastSync = { ok: false, error: (e && e.message) || String(e) }; }
  return lastSync;
}
async function pull() {   // logged-in balance follows your account across devices
  const c = sb(), u = me(); if (!c || !u || pulledFor === u.id) return; pulledFor = u.id;
  try { const { data, error } = await c.from('casino_coins').select('coins').eq('user_id', u.id).maybeSingle(); if (error) throw error;
    if (data && S.dirty) await push();   // you have newer unsynced local coins: keep them
    else if (data) { S.coins = Math.min(MAX_COINS, +data.coins); if (S.coins > S.peak) S.peak = S.coins; save(); const n = $('#czBalN'); if (n) n.textContent = fmt(S.coins); } else await push(); } catch (e) { lbErr = lbSetupMsg(e); }
}
async function loadLB(force) {
  if (lbLoading || (LB && !force)) return; lbLoading = true; paintLB();
  try { const c = sb(); if (!c) throw new Error('offline'); await pull(); await push();
    const { data, error } = await c.from('casino_coins').select('user_id,username,coins').order('coins', { ascending: false }).limit(50); if (error) throw error; LB = data || []; lbErr = ''; }
  catch (e) { lbErr = lbSetupMsg(e); LB = LB || []; }
  lbLoading = false; paintLB();
}
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function lbHtml(limit) {
  const u = me(), medals = ['🥇', '🥈', '🥉'];
  let rows = (LB || []).slice(0, limit).map((r, i) => `<div class="czLbR${u && r.user_id === u.id ? ' me' : ''}"><span class="rk">${medals[i] || '#' + (i + 1)}</span><span class="nm">${esc(r.username || 'trainer')}</span><span class="cn"><i class="czCoin sm"></i> ${fmt(r.coins)}</span></div>`).join('');
  if (!rows) rows = `<div class="czLbE">${lbLoading ? 'LOADING…' : lbErr || 'No players yet — be the first!'}</div>`;
  const mine = u && LB && LB.findIndex(r => r.user_id === u.id);
  const foot = !u ? '<div class="czLbE">Log in to put your PokéCoins on the leaderboard.</div>' : (mine >= limit ? `<div class="czLbR me"><span class="rk">#${mine + 1}</span><span class="nm">You</span><span class="cn"><i class="czCoin sm"></i> ${fmt(S.coins)}</span></div>` : (mine === -1 && LB && LB.length && !lbErr ? `<div class="czLbE">You’re not in the top ${LB.length} yet.</div>` : ''));
  return rows + (lbErr && LB && LB.length ? `<div class="czLbE">${lbErr}</div>` : '') + foot;
}
function paintLB() { const el = $('#czLB'); if (el) el.innerHTML = lbHtml(game === 'lb' ? 50 : 10); }
const lbPanel = n => `<div class="czLb"><div class="czLbH"><b>🏆 LEADERBOARD</b><button class="czQuick" id="czLbRef">REFRESH</button></div><div class="czLbS">RANKED BY POKÉCOINS</div><div id="czLB">${lbHtml(n)}</div></div>`;

/* ---------- shell ---------- */
const TICKER = 'PLAY GAMES, EARN POKÉCOINS, AND CLAIM YOUR DAILY REWARD! <b>SLOTS PAY UP TO ×500</b> NEW BALLOONS EVERY DAY ★ POKÉCOINS ARE FOR FUN ONLY ★ ';
function render() {
  const el = root(); if (!el) return; clearInterval(tickT);
  const stars = [...Array(40)].map(() => `<i style="left:${rnd(100)}%;top:${rnd(100)}%;animation-delay:${rnd(30) / 10}s"></i>`).join('');
  const lobby = `<div class="czTitle"><h2>CASINO</h2><p>Win big, flex harder — spend wisely, trainer.</p></div>
   <div class="czLobby"><button class="czGame wide ${canClaim() ? 'glow' : ''}" data-g="daily"><span class="ico">🎈</span><span><b>DAILY REWARD</b><small id="czDailyLbl">${dailyLabel()}</small></span></button>
   ${Object.entries(GAMES).map(([k, v]) => `<button class="czGame" style="--c:${v.c}" data-g="${k}"><span class="ico">${v.e}</span><span><b>${v.name}</b><small>${v.desc}</small></span></button>`).join('')}
   <button class="czGame czBtnFame" data-g="fame"><span class="ico">🏆</span><span><b>HALL OF FAME</b><small>Your stats</small></span></button></div>
   ${lbPanel(10)}<button class="czQuick" data-g="lb" style="margin:12px auto 0;display:block">VIEW FULL LEADERBOARD</button>
   <p class="czNote">PokéCoins are for fun only — no real-world value, not tied to your Pokédex or the Shop. Your balance is saved in this browser. You start with ${START}.</p>`;
  const body = game === 'lobby' ? lobby : `<button class="czQuick czBack" data-g="lobby">◀ LOBBY</button><div class="czCab">${(GAMES[game] || { view: game === 'daily' ? viewDaily : game === 'lb' ? () => `<h3>🏆 LEADERBOARD</h3>` + lbPanel(50) : viewFame }).view()}</div>`;
  el.innerHTML = `<div class="cz"><div class="czStars">${stars}</div><div class="czTick"><div>${TICKER.repeat(6)}</div></div>
   <div class="czTop"><button class="czExit" data-exit>◀ EXIT</button><div class="czBal" id="czBal"><i class="czCoin"></i><span id="czBalN">${fmt(S.coins)}</span><small>POKÉCOINS</small></div></div>${body}
   <button class="czSnd" id="czSnd" title="Sound">${S.mute ? '🔇' : '🔊'}</button></div>`;
  if (game === 'daily') wireDaily();
  if (game === 'lobby' || game === 'lb') loadLB();
  tickT = setInterval(() => { const l = $('#czDailyLbl'), c = $('#czCount'); if (l) l.textContent = dailyLabel(); if (c && !canClaim()) c.textContent = clock(); if (document.body.dataset.view !== 'casino') clearInterval(tickT); }, 1000);
}
function onClick(e) {
  if (e.target.closest('[data-exit]')) { if (window.PDX && PDX.setView) PDX.setView('dex'); return; }
  if (e.target.closest('#czSnd')) { S.mute = !S.mute; save(); $('#czSnd').textContent = S.mute ? '🔇' : '🔊'; return; }
  if (e.target.id === 'czLbRef') { loadLB(true); return; }
  if (e.target.id === 'czPayBtn') { const b = $('#czPayBody'); b.hidden = !b.hidden; e.target.textContent = b.hidden ? 'SHOW' : 'HIDE'; return; }
  const g = e.target.closest('[data-g]'); if (g && !busy) { game = g.dataset.g; render(); return; }
  const q = e.target.closest('[data-q]'); if (q) { const i = $('#czBet'), v = +i.value || 1; i.value = Math.max(1, Math.min(S.coins, q.dataset.q === 'min' ? 1 : q.dataset.q === 'half' ? Math.floor(v / 2) : q.dataset.q === 'dbl' ? v * 2 : S.coins)); return; }
  const d = e.target.closest('[data-dice]'); if (d) return playDice(d.dataset.dice);
  const r = e.target.closest('[data-rps]'); if (r) return playRps(+r.dataset.rps);
  if (e.target.id === 'czSpin') return game === 'wheel' ? playWheel() : game === 'slots' ? playSlots() : playRange();
  if (e.target.id === 'czReset' && confirm('Reset your PokéCoins and casino stats?')) { try { localStorage.removeItem(KEY); } catch {} S = load(); game = 'lobby'; render(); }
}
function init() {
  const el = root(); if (!el || el._czInit) return; el._czInit = 1;
  el.addEventListener('click', onClick); el.addEventListener('input', e => { if (e.target.id === 'czLo') syncRange(); });
  let was = false;
  const check = () => { const on = document.body.dataset.view === 'casino'; if (on && !was) { game = 'lobby'; render(); } if (!on) clearInterval(tickT); was = on; };
  new MutationObserver(check).observe(document.body, { attributes: true, attributeFilter: ['data-view'] }); check();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && S.dirty) push(); });
window.addEventListener('pagehide', () => { if (S.dirty) push(); });
window.addEventListener('pdx:login', () => { pulledFor = ''; LB = null; if (document.body.dataset.view === 'casino') { render(); } });
window.addEventListener('pdx:logout', () => { pulledFor = ''; LB = null; });
window.PDX_CASINO = {
  get coins() { return S.coins; }, get max() { return MAX_COINS; }, get dirty() { return !!S.dirty; }, get lastSync() { return lastSync; }, syncNow: () => push(),
  get savers() { return S.savers || 0; },
  spend(n) { n = Math.round(n); if (!(n > 0) || S.coins < n) return false; setCoins(S.coins - n, true); return true; },   // used by the Shop
  giveSaver() { S.savers = (S.savers || 0) + 1; save(); },
  slots: {   // owner tools: odds editor hook (see casino-odds.user.js)
    symbols: SYM.map(s => s[0]), defaults: { ...DEF_W }, get weights() { return { ...SW }; },
    set(o) { SW = cleanW(o); try { localStorage.setItem('pdx.casino.odds', JSON.stringify(SW)); } catch {} return { ...SW }; },
    reset() { SW = { ...DEF_W }; try { localStorage.removeItem('pdx.casino.odds'); } catch {} return { ...SW }; },
    stats: o => slotStats(o || SW),
  },
};
init();
})();
