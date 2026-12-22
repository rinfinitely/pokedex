/* casino.js — PokéCoin casino tab (before Admin). Coins live in this browser (localStorage); nothing here touches your dex or the shop. */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const root = () => $('#casinoView');
const KEY = 'pdx.casino.v1';
const rnd = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };   // uniform int 0..n-1
const fmt = n => Math.round(n).toLocaleString();
const dayKey = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const START = 100;
let S = load(), game = 'lobby', busy = false;

function load() {
  let s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
  return Object.assign({ coins: START, last: '', streak: 0, best: 0, peak: START, played: 0, won: 0, wagered: 0, bigWin: 0, daily: 0 }, s);
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }
function setCoins(n, flash) {
  const old = S.coins; S.coins = Math.max(0, Math.round(n)); if (S.coins > S.peak) S.peak = S.coins; save();
  const b = $('#czBal'); if (b) { $('#czBalN').textContent = fmt(S.coins); if (flash && S.coins !== old) { b.classList.remove('up', 'down'); void b.offsetWidth; b.classList.add(S.coins > old ? 'up' : 'down'); } }
}
/* settle one bet: mult = payout multiple of the stake (0 = lost, 1 = refund) */
function settle(bet, mult) {
  const win = Math.floor(bet * mult), net = win - bet;
  S.played++; S.wagered += bet; if (net > 0) { S.won++; if (net > S.bigWin) S.bigWin = net; }
  setCoins(S.coins + net, true); return net;
}
function readBet() {
  const inp = $('#czBet'); const v = Math.floor(+inp.value || 0);
  if (v < 1) { msg('Enter a bet of at least 1 PokéCoin.', 'lose'); return 0; }
  if (v > S.coins) { msg('You don’t have that many PokéCoins.', 'lose'); return 0; }
  return v;
}
function msg(t, cls) { const m = $('#czMsg'); if (m) { m.textContent = t; m.className = 'czMsg ' + (cls || ''); } }
const resultMsg = (net, bet, extra = '') => net > 0 ? msg(`${extra} You won ${fmt(net)} PokéCoins!`, 'win') : net === 0 ? msg(`${extra} Bet returned.`, 'tie') : msg(`${extra} You lost ${fmt(bet)} PokéCoins.`, 'lose');
const betRow = () => `<div class="czRow"><label>Bet <input id="czBet" type="number" min="1" step="1" value="${Math.min(10, Math.max(1, S.coins))}"></label>
  <button class="czQuick" data-q="min">Min</button><button class="czQuick" data-q="half">½</button><button class="czQuick" data-q="dbl">2×</button><button class="czQuick" data-q="max">Max</button></div>`;
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ---------- games ---------- */
const GAMES = {
  daily: { name: 'Daily Reward', e: '🎈', desc: 'Pop a balloon once a day', view: viewDaily },
  dice: { name: 'Dice Roll', e: '🎲', desc: 'Lower or higher · 1.9×', view: viewDice },
  wheel: { name: 'Spin the Wheel', e: '🎡', desc: 'Up to 6×', view: viewWheel },
  slots: { name: 'Slot Machine', e: '🎰', desc: 'Match the symbols', view: viewSlots },
  rps: { name: 'Rock Paper Scissors', e: '✂️', desc: 'Beat the computer · 2×', view: viewRps },
  range: { name: 'Range Roulette', e: '🎯', desc: 'Pick your odds', view: viewRange },
  fame: { name: 'Hall of Fame', e: '🏆', desc: 'Your stats', view: viewFame },
};

/* Daily reward: random PokéCoin amount (same odds as the original), boosted by a claim streak */
const DAILY = [[1000, 3], [100, 10], [50, 15], [20, 20], [10, 52]];
const streakMult = s => Math.min(2, 1 + 0.1 * s);
function canClaim() { return S.last !== dayKey(); }
function viewDaily() {
  const ok = canClaim(), nextStreak = (S.last === dayKey(new Date(Date.now() - 864e5)) ? S.streak : 0) + 1;
  return `<h3>🎈 Daily Reward</h3><p class="muted">Pop a balloon to claim a random amount of PokéCoins — once a day. Claim on consecutive days to build a streak multiplier (+0.1× per day, max 2×).</p>
  <div class="czStat"><div><small>Streak</small><b>${S.streak}</b></div><div><small>Multiplier</small><b>${streakMult(ok ? nextStreak - 1 : S.streak).toFixed(1)}×</b></div><div><small>Total claimed</small><b>${S.daily}</b></div></div>
  <div class="czBalloons" id="czBalloons">${['#ff5d73', '#4cc9f0', '#ffd45e', '#7bd88f'].map(c => `<button class="czBalloon" style="background:${c}" ${ok ? '' : 'disabled'} aria-label="Pop balloon">pop</button>`).join('')}</div>
  <div class="czMsg ${ok ? '' : 'tie'}" id="czMsg" style="text-align:center">${ok ? 'Pick a balloon!' : 'Already claimed today — come back tomorrow (resets at midnight).'}</div>
  <table class="czTbl"><tr><th>Reward</th><th>Chance</th></tr>${DAILY.map(([c, p]) => `<tr><td><i class="czCoin"></i> ${c}</td><td>${p}%</td></tr>`).join('')}</table>`;
}
function wireDaily() {
  $('#czBalloons').addEventListener('click', e => {
    const b = e.target.closest('.czBalloon'); if (!b || busy || !canClaim()) return; busy = true;
    let r = rnd(100), base = 10; for (const [c, p] of DAILY) { if (r < p) { base = c; break; } r -= p; }
    const wasYesterday = S.last === dayKey(new Date(Date.now() - 864e5));
    S.streak = wasYesterday ? S.streak + 1 : 1; if (S.streak > S.best) S.best = S.streak;
    const mult = streakMult(S.streak - 1), amt = Math.round(base * mult);
    S.last = dayKey(); S.daily++; b.classList.add('pop');
    setTimeout(() => { setCoins(S.coins + amt, true); render(); msg(`You got ${fmt(amt)} PokéCoins${mult > 1 ? ` (${base} × ${mult.toFixed(1)} streak)` : ''}! 🎉`, 'win'); busy = false; }, 380);
  });
}

function viewDice() {
  return `<h3>🎲 Dice Roll</h3><p class="muted">Guess whether the die lands lower (1–3) or higher (4–6). Win pays 1.9×.</p>${betRow()}
  <div class="czStage"><div class="czBox" id="czDie">?</div></div>
  <div class="czRow" style="justify-content:center"><button class="czBtn alt" data-dice="lo">Lower (1–3)</button><button class="czBtn" data-dice="hi">Higher (4–6)</button></div><div class="czMsg" id="czMsg"></div>`;
}
async function playDice(side) {
  const bet = readBet(); if (!bet || busy) return; busy = true;
  const d = $('#czDie'); d.classList.add('spin'); for (let i = 0; i < 8; i++) { d.textContent = '⚀⚁⚂⚃⚄⚅'[rnd(6)]; await wait(70); }
  const n = rnd(6) + 1; d.classList.remove('spin'); d.textContent = '⚀⚁⚂⚃⚄⚅'[n - 1];
  const win = side === 'lo' ? n <= 3 : n >= 4; resultMsg(settle(bet, win ? 1.9 : 0), bet, `Rolled ${n}.`); busy = false;
}

const WHEEL = [['Red', '#e5484d', 0, 4], ['Yellow', '#f5c542', 3, 2], ['Blue', '#3e8bff', 2, 3], ['Green', '#3dd68c', 6, 1]];   // [name,color,mult,weight]
function wheelSlots() { const o = []; WHEEL.forEach((w, i) => { for (let k = 0; k < w[3]; k++) o.push(i); }); return o; }   // 10 slices: 4 red, 2 yellow, 3 blue, 1 green
function viewWheel() {
  const slots = [0, 2, 1, 0, 2, 0, 3, 2, 1, 0]; window._czSlots = slots; const n = slots.length;
  const grad = slots.map((i, k) => `${WHEEL[i][1]} ${k * 360 / n}deg ${(k + 1) * 360 / n}deg`).join(',');
  return `<h3>🎡 Spin the Wheel</h3><p class="muted">Yellow 3× · Blue 2× · Green 6× · Red loses.</p>${betRow()}
  <div class="czStage"><div class="czWrap"><div class="czPtr"></div><div class="czWheel" id="czWheel" style="background:conic-gradient(${grad})"></div></div></div>
  <div class="czRow" style="justify-content:center"><button class="czBtn" id="czSpin">Spin</button></div><div class="czMsg" id="czMsg"></div>`;
}
let wheelRot = 0;
async function playWheel() {
  const bet = readBet(); if (!bet || busy) return; busy = true;
  const slots = window._czSlots, n = slots.length, k = rnd(n), seg = 360 / n;
  const target = 360 * 5 + (360 - (k * seg + seg / 2)) + (rnd(60) - 30) * seg / 100;
  wheelRot = Math.ceil(wheelRot / 360) * 360 + target; $('#czWheel').style.transform = `rotate(${wheelRot}deg)`; await wait(3100);
  const w = WHEEL[slots[k]]; resultMsg(settle(bet, w[2]), bet, `${w[0]}!`); busy = false;
}

const SYM = [['🔴', 'Poké Ball', 12, 3], ['⚡', 'Thunder', 8, 6], ['⭐', 'Star', 5, 10], ['🍓', 'Berry', 3, 14], ['💧', 'Drop', 2, 18]];   // [icon,name,3-match mult,weight]
const symPool = () => { const p = []; SYM.forEach((s, i) => { for (let k = 0; k < s[3]; k++) p.push(i); }); return p; };
function viewSlots() {
  return `<h3>🎰 Slot Machine</h3><p class="muted">Three of a kind pays big; any two pays 1.2×.</p>${betRow()}
  <div class="czStage"><div class="czBox" id="r0">?</div><div class="czBox" id="r1">?</div><div class="czBox" id="r2">?</div></div>
  <div class="czRow" style="justify-content:center"><button class="czBtn" id="czSpin">Spin the Slots</button></div><div class="czMsg" id="czMsg"></div>
  <table class="czTbl"><tr><th>Symbols</th><th>Pays</th></tr>${SYM.map(s => `<tr><td>${s[0].repeat(3)} ${s[1]}</td><td>${s[2]}×</td></tr>`).join('')}<tr><td>Any pair</td><td>1.2×</td></tr></table>`;
}
async function playSlots() {
  const bet = readBet(); if (!bet || busy) return; busy = true; const pool = symPool(), r = [pool[rnd(pool.length)], pool[rnd(pool.length)], pool[rnd(pool.length)]];
  const boxes = [0, 1, 2].map(i => $('#r' + i)); boxes.forEach(b => b.classList.add('spin'));
  for (let i = 0; i < 3; i++) { for (let t = 0; t < 7; t++) { for (let j = i; j < 3; j++) boxes[j].textContent = SYM[rnd(SYM.length)][0]; await wait(70); } boxes[i].classList.remove('spin'); boxes[i].textContent = SYM[r[i]][0]; }
  let mult = 0, note = 'No match.';
  if (r[0] === r[1] && r[1] === r[2]) { mult = SYM[r[0]][2]; note = `Triple ${SYM[r[0]][1]}!`; } else if (r[0] === r[1] || r[1] === r[2] || r[0] === r[2]) { mult = 1.2; note = 'A pair!'; }
  resultMsg(settle(bet, mult), bet, note); busy = false;
}

const RPS = [['rock', '🪨'], ['paper', '📄'], ['scissors', '✂️']];
function viewRps() {
  return `<h3>✂️ Rock Paper Scissors</h3><p class="muted">Beat the computer to win 2×. A tie returns your bet.</p>${betRow()}
  <div class="czStage"><div style="text-align:center">You<div class="czBox" id="czYou">?</div></div><div style="text-align:center">Computer<div class="czBox" id="czCpu">?</div></div></div>
  <div class="czRow" style="justify-content:center">${RPS.map((r, i) => `<button class="czBtn alt" data-rps="${i}">${r[1]} ${r[0]}</button>`).join('')}</div><div class="czMsg" id="czMsg"></div>`;
}
async function playRps(i) {
  const bet = readBet(); if (!bet || busy) return; busy = true; const c = rnd(3), cpu = $('#czCpu'); $('#czYou').textContent = RPS[i][1]; cpu.classList.add('spin');
  for (let k = 0; k < 7; k++) { cpu.textContent = RPS[rnd(3)][1]; await wait(80); } cpu.classList.remove('spin'); cpu.textContent = RPS[c][1];
  const res = i === c ? 'tie' : (i - c + 3) % 3 === 1 ? 'win' : 'lose'; resultMsg(settle(bet, res === 'win' ? 2 : res === 'tie' ? 1 : 0), bet, res === 'tie' ? 'Tie.' : res === 'win' ? 'You win.' : 'Computer wins.'); busy = false;
}

let rangeLo = 1, rangeHi = 10; const RMAX = 50;
const rMult = () => Math.round(RMAX * 0.96 / (rangeHi - rangeLo + 1) * 100) / 100;
function viewRange() {
  return `<h3>🎯 Range Roulette</h3><p class="muted">The wheel picks 1–${RMAX}. Choose a range — the smaller it is, the bigger the payout.</p>
  <div class="czRow"><label>From <input id="czLo" type="number" min="1" max="${RMAX}" value="${rangeLo}"></label><label>to <input id="czHi" type="number" min="1" max="${RMAX}" value="${rangeHi}"></label>
  <b>Multiplier: <span id="czMult">${rMult().toFixed(2)}</span>×</b></div>${betRow()}
  <div class="czStage"><div class="czBox" id="czRes">?</div></div>
  <div class="czRow" style="justify-content:center"><button class="czBtn" id="czSpin">Spin the Roulette</button></div><div class="czMsg" id="czMsg"></div>`;
}
function syncRange() {
  let lo = Math.floor(+$('#czLo').value) || 1, hi = Math.floor(+$('#czHi').value) || 1; lo = Math.min(RMAX, Math.max(1, lo)); hi = Math.min(RMAX, Math.max(1, hi)); if (lo > hi) [lo, hi] = [hi, lo];
  rangeLo = lo; rangeHi = hi; $('#czMult').textContent = rMult().toFixed(2);
}
async function playRange() {
  syncRange(); const bet = readBet(); if (!bet || busy) return; busy = true; const b = $('#czRes'); b.classList.add('spin');
  for (let k = 0; k < 10; k++) { b.textContent = rnd(RMAX) + 1; await wait(70); } const n = rnd(RMAX) + 1; b.classList.remove('spin'); b.textContent = n;
  const win = n >= rangeLo && n <= rangeHi; resultMsg(settle(bet, win ? rMult() : 0), bet, `Landed on ${n}.`); busy = false;
}

function viewFame() {
  const rtp = S.wagered ? Math.round(S.won / S.played * 100) : 0;
  return `<h3>🏆 Hall of Fame</h3><div class="czStat"><div><small>Balance</small><b>${fmt(S.coins)}</b></div><div><small>Peak balance</small><b>${fmt(S.peak)}</b></div><div><small>Biggest win</small><b>${fmt(S.bigWin)}</b></div>
  <div><small>Bets played</small><b>${fmt(S.played)}</b></div><div><small>Win rate</small><b>${rtp}%</b></div><div><small>Total wagered</small><b>${fmt(S.wagered)}</b></div><div><small>Best daily streak</small><b>${S.best}</b></div></div>
  <div class="czRow"><button class="czBtn warn" id="czReset">Reset my casino</button></div>`;
}

/* ---------- shell ---------- */
function render() {
  const el = root(); if (!el) return;
  const g = GAMES[game];
  el.innerHTML = `<div class="cz"><div class="czHead"><h2>🎰 Casino</h2><div class="czBal" id="czBal"><i class="czCoin"></i><span id="czBalN">${fmt(S.coins)}</span> PokéCoins</div></div>
  <div class="czNav"><button data-g="lobby" class="${game === 'lobby' ? 'on' : ''}">Lobby</button>${Object.entries(GAMES).map(([k, v]) => `<button data-g="${k}" class="${game === k ? 'on' : ''}">${v.e} ${v.name}</button>`).join('')}</div>
  <div class="czCard">${game === 'lobby' ? `<div class="czLobby">${Object.entries(GAMES).map(([k, v]) => `<button class="czGame" data-g="${k}"><span class="e">${v.e}</span><b>${v.name}</b><small>${v.desc}</small></button>`).join('')}</div>
    <p class="czNote">PokéCoins are for fun only — they have no real-world value and aren’t tied to your Pokédex or the shop. Your balance is saved in this browser. You start with ${START}; claim the Daily Reward to earn more.</p>` : g.view()}</div></div>`;
  if (game === 'daily') wireDaily();
}
function onClick(e) {
  const g = e.target.closest('[data-g]'); if (g && !busy) { game = g.dataset.g; render(); return; }
  const q = e.target.closest('[data-q]'); if (q) { const i = $('#czBet'), m = S.coins; i.value = Math.max(1, q.dataset.q === 'min' ? 1 : q.dataset.q === 'half' ? Math.floor((+i.value || 1) / 2) : q.dataset.q === 'dbl' ? Math.min(m, (+i.value || 1) * 2) : m); return; }
  const d = e.target.closest('[data-dice]'); if (d) return playDice(d.dataset.dice);
  const r = e.target.closest('[data-rps]'); if (r) return playRps(+r.dataset.rps);
  if (e.target.id === 'czSpin') return game === 'wheel' ? playWheel() : game === 'slots' ? playSlots() : playRange();
  if (e.target.id === 'czReset' && confirm('Reset your PokéCoins and casino stats?')) { S = load.call(null, localStorage.removeItem(KEY)); save(); render(); }
}
function init() {
  const el = root(); if (!el || el._czInit) return; el._czInit = 1;
  el.addEventListener('click', onClick);
  el.addEventListener('input', e => { if (e.target.id === 'czLo' || e.target.id === 'czHi') syncRange(); });
  let was = false;
  const check = () => { const on = document.body.dataset.view === 'casino'; if (on && !was) { game = 'lobby'; render(); } was = on; };
  new MutationObserver(check).observe(document.body, { attributes: true, attributeFilter: ['data-view'] }); check();
}
window.PDX_CASINO = { get coins() { return S.coins; } };
init();
})();
