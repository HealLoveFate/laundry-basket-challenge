'use strict';

/* =====================================================================
   SETTINGS — change the game here
   ===================================================================== */
const CONFIG = {
  gameSeconds: 120,
  items: {                       // points for each clothing type
    socks:     { label: 'SOCKS',     points: 2 },
    underwear: { label: 'UNDERWEAR', points: 3 },
    shirt:     { label: 'SHIRT',     points: 2 },
    trousers:  { label: 'TROUSERS',  points: 3 },
    jacket:    { label: 'JACKET',    points: 5 },
  },
  wrongMultiplier: 2,            // wrong item in basket loses points x this
  copiesPerItem: 2,              // how many of each type lie on the floor (5 types x 2 = 10)
  aimLine: true,                 // dashed line showing where the throw will go
  powerStepMs: 160,              // time to gain one power level while holding
  maxPower: 10,
  basketSize: 0.145,              // basket width as a share of screen width: computer / landscape
  basketSizePortrait: 0.13,      // phone held upright (smaller = harder)
  musicVolume: 0.45,             // background music, 0 to 1
  gravity: 1900,
  // Basket speed per stage, as a fraction of the play-area width per second
  stages: [
    { from: 0,  speed: [0.060, 0.085], turn: [3.0, 5.0], pause: 0.00, bob: 0 },
    { from: 20, speed: [0.100, 0.130], turn: [2.5, 4.5], pause: 0.08, bob: 5 },
    { from: 40, speed: [0.130, 0.170], turn: [2.0, 4.0], pause: 0.12, bob: 9 },
  ],
  milestones: [
    { score: 20, title: '💌 20 POINTS!', text:
`Hi, 

Congratulations for the first part of the game.

To love someone is to see all of their magic, and to remind them of it when they have forgotten.-  Elena Armas   ❤️

I hope having each other in our lives brings us more happiness, more laughter, and more support. I hope we always see the best in each other, openly express our appreciation, and never hold back from encouraging and supporting one another.` },
    { score: 40, title: '🎈 40 POINTS!', text:
`In every real person a child is hidden that wants to play.- Friedrich Nietzsche

Thank you for reminding me that the playful, childish side of me has always been there, just waiting for someone who truly appreciates those little things. ❤️

And thank you for opening up to me when we’re together. I’ll be gentle with your heart — I’ll melt it, not burn it. 🤡` },
    { score: 60, title: '🏆 60 POINTS!', text:
`Oh my gosh! Can you believe it? He threw every single piece of clothing into the laundry basket perfectly!!!

Love and magic have a great deal in common. They enrich the soul, delight the heart.  - Nora Roberts

I hope my presence has brought a little more fun and warmth to your 2026. Wishing you a beautiful and wonderful 2027 filled with happiness and good things. Happy New Year! ✨` },
  ],
};

const TYPES = Object.keys(CONFIG.items);
// Colours are only a trap: scoring looks at the TYPE of clothing, never its colour
const COLOURS = 4;
const artName = (type, colour) => colour ? `${type}-${colour}` : type;
const $ = id => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- images (relative paths, works on GitHub Pages) ---------- */
const IMG = {};
[...TYPES.flatMap(t => [...Array(COLOURS).keys()].flatMap(c => [artName(t, c), artName(t, c) + '-dirty'])), 'basket', 'basket-small'].forEach(n => { IMG[n] = new Image(); IMG[n].src = `assets/images/${n}.svg?v=7`; });

/* ---------- sound ---------- */
const Sound = {
  names: ['start', 'charge', 'throw', 'success', 'wrong', 'reward', 'gameover'],
  ctx: null, buffers: {}, tags: {}, live: {}, muted: false, played: [],
  wantMusic: false, musicSrc: null, musicGain: null, musicTag: null, noBuffer: false,
  music(on) { this.wantMusic = on; this.syncMusic(); },
  duck(low) {                      // quieter while a message is on screen
    const v = CONFIG.musicVolume * (low ? 0.35 : 1);
    if (this.musicGain) this.musicGain.gain.value = v;
    if (this.musicTag) this.musicTag.volume = v;
  },
  syncMusic() {
    const on = this.wantMusic && !this.muted && !document.hidden;
    if (!on) {
      if (this.musicSrc) { this.musicSrc.stop(); this.musicSrc = null; }
      if (this.musicTag) this.musicTag.pause();
      return;
    }
    if (this.buffers.music) {
      if (this.musicSrc) return;
      this.musicGain = this.ctx.createGain();
      this.musicSrc = this.ctx.createBufferSource();
      this.musicSrc.buffer = this.buffers.music; this.musicSrc.loop = true;
      this.musicSrc.connect(this.musicGain); this.musicGain.connect(this.ctx.destination);
      this.musicGain.gain.value = CONFIG.musicVolume;
      this.musicSrc.start();
    } else if (this.noBuffer || !this.ctx) {      // file:// fallback
      if (!this.musicTag) { this.musicTag = new Audio('assets/sounds/music.wav'); this.musicTag.loop = true; this.musicTag.volume = CONFIG.musicVolume; }
      const p = this.musicTag.play(); if (p) p.catch(() => {});
    }                                             // otherwise: starts once loaded
  },
  init() {
    try { this.muted = localStorage.getItem('lbc-muted') === '1'; } catch (e) {}
    this.names.forEach(n => { this.tags[n] = new Audio(`assets/sounds/${n}.wav`); this.tags[n].preload = 'auto'; });
    this.updateButtons();
  },
  unlock() {                       // must be called from a user gesture (iOS)
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      this.ctx = new AC();
      [...this.names, 'music'].forEach(n => fetch(`assets/sounds/${n}.wav`)
        .then(r => r.arrayBuffer())
        .then(b => new Promise((ok, no) => this.ctx.decodeAudioData(b, ok, no)))
        .then(buf => { this.buffers[n] = buf; if (n === 'music') this.syncMusic(); })
        .catch(() => { if (n === 'music') { this.noBuffer = true; this.syncMusic(); } }));  // file:// uses <audio>
    }
    if (this.ctx.state !== 'running') this.ctx.resume();
  },
  play(n) {
    if (this.muted) return;
    this.played.push(n); if (this.played.length > 50) this.played.shift();
    if (this.buffers[n]) {
      const s = this.ctx.createBufferSource();
      s.buffer = this.buffers[n]; s.connect(this.ctx.destination); s.start();
      this.live[n] = s;
    } else {
      const a = this.tags[n]; a.currentTime = 0;
      const p = a.play(); if (p) p.catch(() => {});
    }
  },
  stop(n) {
    if (this.live[n]) { try { this.live[n].stop(); } catch (e) {} delete this.live[n]; }
    this.tags[n].pause();
  },
  toggle() {
    this.muted = !this.muted;
    if (this.muted) this.names.forEach(n => this.stop(n));
    try { localStorage.setItem('lbc-muted', this.muted ? '1' : '0'); } catch (e) {}
    this.syncMusic();
    this.updateButtons();
  },
  updateButtons() {
    document.querySelectorAll('.sound-btn').forEach(b => {
      b.textContent = this.muted ? '🔇' : '🔊'; b.setAttribute('aria-pressed', String(this.muted));
    });
  },
};

/* ---------- state ---------- */
const canvas = $('canvas'), ctx = canvas.getContext('2d');
let W = 1000, H = 700, scale = 1;
let G;                              // whole game state

function newState() {
  return {
    mode: 'playing',                // playing | message | over
    time: CONFIG.gameSeconds, score: 0,
    unlocked: new Set(),
    target: null, history: [],
    items: [], selected: null, flight: null, leftovers: [], popups: [], sparks: [],
    charging: false, chargeStart: 0, power: 1,
    basket: { x: W / 2, v: 0, want: 0, timer: 0, bob: 0, phase: 0, squash: 0 },
    nextId: 1,
  };
}

/* ---------- layout ---------- */
const L = {
  floorTop: () => H * 0.44,
  rimY:     () => L.floorTop() - L.basketH() * 0.8,   // basket opening height
  basketW:  () => W * (innerHeight > innerWidth ? CONFIG.basketSizePortrait : CONFIG.basketSize),
  basketH:  () => L.basketW() * 0.74,
  itemSize: () => clamp(floorGrid().cell * 0.95, 30, 92),
};

function resize() {
  const r = $('stage').getBoundingClientRect();
  if (!r.width || !r.height) return;
  const oldW = W, oldH = H;
  // Logical world follows the screen shape, so phones get their own layout
  H = 700; W = Math.round(H * r.width / r.height);
  if (W < 460) { W = 460; H = Math.round(W * r.height / r.width); }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
  scale = canvas.width / W;
  if (G && (oldW !== W || oldH !== H)) {
    G.basket.x *= W / oldW;
    G.items.forEach(it => { it.x *= W / oldW; it.y *= H / oldH; });
    if (Math.abs((W / H) / (oldW / oldH) - 1) > 0.15) layoutItems(G.items);
    if (G.flight) G.flight = respawnAfterResize(G.flight);
    G.leftovers = [];
  }
}
// Rotating the phone mid-throw: that throw is cancelled, no score change
function respawnAfterResize(f) { addItem(f.type); return null; }

/* ---------- clothes on the floor ---------- */
// Grid that fits every item on the visible floor without overlapping
function floorGrid() {
  const top = L.floorTop() + 12, height = H - 8 - top;
  const width = W * (G && G.score >= 20 ? 0.99 : 0.94);        // more scattered later on
  const need = TYPES.length * CONFIG.copiesPerItem + 2;
  let best = { cell: 0 };
  for (let cols = 3; cols <= 20; cols++) {
    const rows = Math.ceil(need / cols), cell = Math.min(W * 0.94 / cols, height / rows);
    if (cell > best.cell) best = { cell, cols, rows };
  }
  return { ...best, top, height, width };
}
function floorCells() {
  const g = floorGrid(), cw = g.width / g.cols, rh = g.height / g.rows;
  const left = (W - g.width) / 2, cells = [];
  for (let r = 0; r < g.rows; r++)
    for (let c = 0; c < g.cols; c++)
      cells.push({ x: left + cw * (c + 0.5), y: g.top + rh * (r + 0.5), cw, rh });
  return cells.sort(() => Math.random() - 0.5);
}
function place(item, cell) {
  const size = L.itemSize();
  const jx = Math.max(0, (cell.cw - size) / 2), jy = Math.max(0, (cell.rh - size) / 2);
  item.x = clamp(cell.x + rand(-jx, jx), size / 2 + 4, W - size / 2 - 4);
  item.y = clamp(cell.y + rand(-jy, jy), L.floorTop() + size * 0.5, H - size / 2 - 2);
  item.rot = rand(-0.4, 0.4);
}
function layoutItems(items) {
  const cells = floorCells();
  items.forEach((it, i) => place(it, cells[i % cells.length]));
  items.sort((a, b) => a.y - b.y);
}
// a colour not already on the floor for this type, so the two copies differ
function freshColour(type) {
  const used = G.items.filter(i => i.type === type).map(i => i.colour);
  const free = [...Array(COLOURS).keys()].filter(c => !used.includes(c));
  return free[Math.floor(Math.random() * free.length)] || 0;
}
function addItem(type) {
  const size = L.itemSize();
  const cells = floorCells();
  // pick the emptiest cell
  const gap = c => Math.min(9999, ...G.items.map(i => Math.hypot(i.x - c.x, i.y - c.y)));
  cells.sort((a, b) => Math.min(gap(b), size * 1.2) - Math.min(gap(a), size * 1.2));
  const item = { id: G.nextId++, type, colour: freshColour(type), born: performance.now() };
  place(item, cells[0]);
  G.items.push(item);
  G.items.sort((a, b) => a.y - b.y);
}

/* ---------- target ---------- */
function nextTarget() {
  const h = G.history;
  let pool = TYPES;
  if (h.length >= 2 && h[h.length - 1] === h[h.length - 2]) pool = TYPES.filter(t => t !== h[h.length - 1]);
  G.target = pool[Math.floor(Math.random() * pool.length)];
  h.push(G.target);
  G.targetColour = Math.floor(Math.random() * COLOURS);    // the icon's colour is random on purpose
  $('targetImg').src = IMG[artName(G.target, G.targetColour)].src;
  $('targetName').textContent = CONFIG.items[G.target].label;
  bump($('targetName').closest('.stat'));
}

/* ---------- basket movement ---------- */
const stageFor = score => CONFIG.stages.reduce((s, x) => score >= x.from ? x : s, CONFIG.stages[0]);

function updateBasket(dt) {
  const b = G.basket, s = stageFor(G.score), half = L.basketW() / 2 + 6;
  const elapsed = 1 - G.time / CONFIG.gameSeconds;
  b.timer -= dt;
  if (b.timer <= 0) {
    if (Math.random() < s.pause && b.want !== 0) { b.want = 0; b.timer = rand(0.25, 0.6); }
    else {
      const dir = b.want === 0 ? (Math.random() < 0.5 ? -1 : 1) : (Math.random() < 0.65 ? -Math.sign(b.want) : Math.sign(b.want));
      b.want = dir * rand(s.speed[0], s.speed[1]) * (1 + 0.15 * elapsed);   // slowly faster over time
      b.timer = rand(s.turn[0], s.turn[1]);
    }
  }
  b.v += (b.want * W - b.v) * Math.min(1, dt * 5);       // smooth acceleration
  b.x += b.v * dt;
  if (b.x < half)     { b.x = half;     b.want =  Math.abs(b.want || s.speed[0]); b.v =  Math.abs(b.v); }
  if (b.x > W - half) { b.x = W - half; b.want = -Math.abs(b.want || s.speed[0]); b.v = -Math.abs(b.v); }
  b.phase += dt * 2.3;
  b.bob = Math.sin(b.phase) * s.bob;
  b.squash = Math.max(0, b.squash - dt * 3);
}

/* ---------- throwing physics ---------- */
// Power decides how far the item travels (and how high it arcs) before it
// comes back down to basket-opening height. Direction is toward the side the
// basket is on at the moment of release; there is no aiming help.
function launchVelocity(x, y, power, dir) {
  const k = (power - 1) / (CONFIG.maxPower - 1);
  const distance = W * (0.04 + 0.88 * k);
  const rim = L.rimY();
  const apex = rim - (rim * (0.22 + 0.55 * k));          // screen y of the highest point
  const g = CONFIG.gravity;
  const vy = -Math.sqrt(2 * g * (y - apex));
  const t = -vy / g + Math.sqrt(2 * (rim - apex) / g);
  return { vx: dir * distance / t, vy };
}

// The path the selected item would take, using the same physics as the throw
function aimPath(it, power) {
  const dir = G.basket.x >= it.x ? 1 : -1;
  const v = launchVelocity(it.x, it.y, power, dir);
  let { x, y } = it, vy = v.vy;
  const points = [{ x, y }];
  while (!(vy > 0 && y >= L.rimY()) && points.length < 600) {
    vy += CONFIG.gravity * STEP; x += v.vx * STEP; y += vy * STEP;
    points.push({ x, y });
  }
  return points;
}
function drawAim() {
  const it = G.selected;
  if (!CONFIG.aimLine || !it || G.flight) return;
  const pts = aimPath(it, G.charging ? currentPower() : 1);
  const end = pts[pts.length - 1], before = pts[Math.max(0, pts.length - 6)];
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  [['#fff', 11], ['#e0245e', 5]].forEach(([color, width]) => {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash([12, 13]);
    ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
  });
  // arrow head shows the direction
  ctx.setLineDash([]);
  ctx.translate(end.x, end.y); ctx.rotate(Math.atan2(end.y - before.y, end.x - before.x));
  ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-12, -14); ctx.lineTo(-12, 14); ctx.closePath();
  ctx.fillStyle = '#e0245e'; ctx.strokeStyle = '#222'; ctx.lineWidth = 3; ctx.fill(); ctx.stroke();
  ctx.restore();
}

function throwItem(power) {
  const it = G.selected;
  if (!it || G.flight || G.mode !== 'playing') return;
  const dir = G.basket.x >= it.x ? 1 : -1;
  const v = launchVelocity(it.x, it.y, power, dir);
  G.items = G.items.filter(i => i !== it);               // leaves the floor for good
  G.selected = null;
  G.flight = { id: it.id, type: it.type, colour: it.colour, x: it.x, y: it.y, rot: it.rot, spin: dir * rand(4, 9), vx: v.vx, vy: v.vy, floorY: it.y, scored: false };
  Sound.play('throw');
  showSelected();
}

function updateFlight(dt) {
  const f = G.flight;
  if (!f) return;
  const px = f.x, py = f.y;
  f.vy += CONFIG.gravity * dt;
  f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.spin * dt;

  const b = G.basket, half = L.basketW() / 2, rim = L.rimY() + b.bob, r = half * 0.14;                      // rim thickness scales with the basket
  if (!f.scored && f.vy > 0) {
    if (py <= rim && f.y > rim) {                        // crossed the opening height
      const x = px + (f.x - px) * (rim - py) / (f.y - py);
      const off = x - b.x;
      if (Math.abs(off) <= half * 0.95) return scoreHit(f);
      if (Math.abs(off) <= half + r) {                   // clipped the rim: bounce away
        f.y = rim - 1;
        f.vy = -f.vy * 0.35;
        f.vx = Math.sign(off) * (Math.abs(f.vx) * 0.4 + 90);
        f.spin = -f.spin;
      }
    } else if (f.y > rim && f.y < rim + L.basketH() && Math.abs(f.x - b.x) < half + r * 0.5 && Math.abs(px - b.x) >= half * 0.95) {
      f.vx = Math.sign(f.x - b.x || 1) * (Math.abs(f.vx) * 0.35 + 60) ;   // hit the side
      f.x = b.x + Math.sign(f.x - b.x || 1) * (half + r * 0.5);
    }
  }
  const ground = Math.max(f.floorY, L.floorTop() + L.itemSize() * 0.6);
  const landed = f.vy > 0 && f.y >= ground;
  const gone = f.x < -100 || f.x > W + 100 || f.y > H + 100;
  if (landed || gone) {                                  // miss: no points, no penalty
    G.flight = null;
    if (landed) {
      G.leftovers.push({ type: f.type, colour: f.colour, x: f.x, y: ground, rot: f.rot, life: 0.9 });
      popup('Missed!', clamp(f.x, 60, W - 60), ground - 40, '#555');
    }
    addItem(f.type);
    showSelected();
  }
}

/* ---------- scoring ---------- */
function scoreHit(f) {
  if (f.scored) return;
  f.scored = true;
  G.flight = null;                  // removed at once, so it can only count once
  const b = G.basket, pts = CONFIG.items[f.type].points;
  const before = G.score;
  b.squash = 1;
  if (f.type === G.target) {
    G.score += pts;
    popup(`+${pts}  Great!`, b.x, L.rimY() - 30, '#1d8a2e');
    Sound.play('success');
    sparkle(b.x, L.rimY() + b.bob);
  } else {
    const loss = pts * CONFIG.wrongMultiplier;
    G.score = Math.max(0, G.score - loss);
    popup(`-${loss}  Wrong item!`, b.x, L.rimY() - 30, '#d41c4e');
    Sound.play('wrong');
    $('stage').classList.remove('shake'); void $('stage').offsetWidth; $('stage').classList.add('shake');
  }
  addItem(f.type);
  nextTarget();
  updateHud();
  if (G.score !== before) bump($('score'));
  showSelected();
  checkMilestones();
}

// glow and little stars when the right item lands in the basket
function sparkle(x, y) {
  const colors = ['#ffd93b', '#fff', '#ff8fbb', '#6ec6ff'];
  G.sparks.push({ glow: true, x, y, life: 0.8, max: 0.8 });
  for (let i = 0; i < 26; i++) {
    const angle = -Math.PI * rand(0.02, 0.98), speed = rand(130, 420), life = rand(0.7, 1.3);
    G.sparks.push({ x: x + rand(-40, 40), y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      r: rand(7, 17), rot: rand(0, 6), color: colors[i % colors.length], life, max: life });
  }
}
function updateSparks(dt) {
  G.sparks.forEach(p => {
    p.life -= dt;
    if (!p.glow) { p.vy += 380 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += dt * 4; }
  });
  G.sparks = G.sparks.filter(p => p.life > 0);
}
function drawSparks() {
  G.sparks.forEach(p => {
    const k = p.life / p.max;
    ctx.save(); ctx.translate(p.x, p.y); ctx.globalAlpha = Math.min(1, k * 1.8);
    if (p.glow) {
      const R = L.basketW() * (1.2 - k * 0.4), g = ctx.createRadialGradient(0, 0, 5, 0, 0, R);
      g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.35, 'rgba(255,225,80,.75)'); g.addColorStop(1, 'rgba(255,225,80,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.fill();
    } else {
      ctx.rotate(p.rot); ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 ? p.r * 0.45 : p.r, a = i * Math.PI / 5;
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath(); ctx.fillStyle = p.color; ctx.strokeStyle = '#d98b00'; ctx.lineWidth = 2; ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  });
}

function checkMilestones() {
  const m = CONFIG.milestones.find(m => G.score >= m.score && !G.unlocked.has(m.score));
  if (!m) return;
  G.unlocked.add(m.score);          // once only, even if the score drops later
  G.mode = 'message';               // freezes timer, basket and physics
  cancelCharge();
  Sound.play('reward');
  Sound.duck(true);
  // the last message also offers a fresh game
  $('msgAgain').classList.toggle('hidden', m !== CONFIG.milestones[CONFIG.milestones.length - 1]);
  $('msgTitle').textContent = m.title;
  $('msgText').textContent = m.text;
  const fl = document.querySelector('.floaties');
  fl.innerHTML = '';
  for (let i = 0; i < 24; i++) {
    const s = document.createElement('span');
    s.textContent = ['❤️', '⭐', '💖', '✨'][i % 4];
    s.style.left = rand(0, 95) + '%';
    s.style.animationDuration = rand(3, 7) + 's';
    s.style.animationDelay = rand(-6, 0) + 's';
    fl.appendChild(s);
  }
  $('msgModal').classList.remove('hidden');
  const sc = $('msgModal').querySelector('.scroll');
  sc.scrollTop = 0;
  updateMoreHint();
}
// Very short screens: tell the reader there is more text below
function updateMoreHint() {
  const sc = $('msgModal').querySelector('.scroll');
  $('more').classList.toggle('hidden', sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4);
}

function closeMessage() {
  if (!G || G.mode !== 'message') return;
  $('msgModal').classList.add('hidden');
  G.mode = 'playing';
  Sound.duck(false);
}

/* ---------- controls ---------- */
function selectAt(x, y) {
  if (!G || G.mode !== 'playing' || G.charging) return;
  let best = null, dist = L.itemSize() * 0.65;
  G.items.forEach(it => { const d = Math.hypot(it.x - x, it.y - y); if (d < dist) { best = it; dist = d; } });
  if (best) { G.selected = best; showSelected(); }
}
function showSelected() {
  const it = G.selected, img = $('selImg');
  img.classList.toggle('hidden', !it);
  if (it) img.src = IMG[artName(it.type, it.colour)].src;
  $('selName').textContent = it ? CONFIG.items[it.type].label : 'Nothing picked';
  $('powerBtn').disabled = !it || !!G.flight;
  $('hint').textContent = G.flight ? 'Flying…' : it ? 'Hold POWER, aim the line, release!' : 'Tap a piece of clothing on the floor';
}
function showPower(n) {
  $('powerNum').textContent = n;
  $('powerTop').textContent = G && G.charging ? n : '–';
  [...$('meter').children].forEach((c, i) => c.classList.toggle('on', G && G.charging && i < n));
}
function startCharge() {
  if (!G || G.mode !== 'playing' || !G.selected || G.flight || G.charging) return;
  G.charging = true; G.chargeStart = performance.now(); G.power = 1;
  $('powerBtn').classList.add('charging');
  Sound.play('charge');
  showPower(1);
}
function currentPower() {
  return Math.min(CONFIG.maxPower, 1 + Math.floor((performance.now() - G.chargeStart) / CONFIG.powerStepMs));
}
function releaseCharge() {
  if (!G || !G.charging) return;
  const p = currentPower();
  cancelCharge();
  G.power = p;
  throwItem(p);
}
function cancelCharge() {
  if (G) G.charging = false;
  $('powerBtn').classList.remove('charging');
  Sound.stop('charge');
  showPower(1);
}

/* ---------- game flow ---------- */
function startGame() {
  Sound.unlock();
  Sound.stop('gameover');
  Sound.play('start');
  Sound.music(false); Sound.music(true); Sound.duck(false);   // restart from the top
  ['home', 'howModal', 'overModal', 'msgModal'].forEach(id => $(id).classList.add('hidden'));
  $('game').classList.remove('hidden');
  G = null;
  resize();
  G = newState();
  TYPES.forEach(type => { for (let i = 0; i < CONFIG.copiesPerItem; i++) G.items.push({ id: G.nextId++, type, colour: freshColour(type) }); });
  layoutItems(G.items);
  stopConfetti();
  cancelCharge();
  nextTarget();
  updateHud();
  showSelected();
}

function endGame() {
  G.mode = 'over';
  G.time = 0;
  cancelCharge();
  G.flight = null; G.selected = null;
  showSelected();
  $('powerBtn').disabled = true;
  updateHud();
  Sound.music(false);
  Sound.play('gameover');
  const n = G.unlocked.size, win = n === CONFIG.milestones.length;
  $('finalScore').textContent = G.score;
  $('finalMsgs').textContent = `${n} / ${CONFIG.milestones.length}`;
  $('finalTier').textContent = n ? Math.max(...G.unlocked) + ' points' : 'None yet';
  $('trophy').textContent = win ? '🏆' : '🧺';
  $('trophy').classList.toggle('win', win);
  $('finalCheer').textContent = win ? '🎉 Amazing! You completed the Laundry Basket Challenge! 🎉'
    : `So close! You scored ${G.score}. Try again and reach 60 points!`;
  $('overModal').classList.remove('hidden');
  if (win) startConfetti();
}

function updateHud() {
  const t = Math.ceil(G.time);
  $('time').textContent = t;
  $('time').classList.toggle('low', t <= 10);
  $('score').textContent = G.score;
}
function bump(el) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
function popup(text, x, y, color) { G.popups.push({ text, x, y, color, life: 1.2 }); }

/* ---------- confetti ---------- */
let confettiId = 0;
function startConfetti() {
  const c = $('confetti'), x = c.getContext('2d');
  c.width = innerWidth; c.height = innerHeight;
  const bits = Array.from({ length: 160 }, () => ({ x: rand(0, c.width), y: rand(-c.height, 0), v: rand(90, 230), r: rand(0, 6), col: ['#ff8fbb', '#ffd93b', '#6ec6ff', '#6cbf4b', '#ff8a3d'][Math.floor(rand(0, 5))] }));
  let last = performance.now();
  const step = now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    x.clearRect(0, 0, c.width, c.height);
    bits.forEach(b => {
      b.y += b.v * dt; b.r += dt * 5;
      if (b.y > c.height) b.y = -10;
      x.save(); x.translate(b.x, b.y); x.rotate(b.r); x.fillStyle = b.col; x.fillRect(-5, -3, 10, 7); x.restore();
    });
    confettiId = requestAnimationFrame(step);
  };
  confettiId = requestAnimationFrame(step);
}
function stopConfetti() {
  cancelAnimationFrame(confettiId);
  const c = $('confetti'); c.getContext('2d').clearRect(0, 0, c.width, c.height);
}

/* ---------- drawing ---------- */
function blob(x, y, rx, ry, fill) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fillStyle = fill; ctx.fill(); ctx.stroke();
}
function drawRoom() {
  const ft = L.floorTop();
  ctx.fillStyle = '#ffe3ee'; ctx.fillRect(0, 0, W, ft);
  ctx.fillStyle = '#fff0f6'; for (let x = 20; x < W; x += 80) ctx.fillRect(x, 0, 34, ft);
  ctx.fillStyle = '#ffedc7'; ctx.fillRect(0, ft, W, H - ft);
  ctx.lineWidth = 2; ctx.strokeStyle = '#e8cc98';
  for (let y = ft + 45, i = 0; y < H; y += 55, i++) { ctx.beginPath(); ctx.moveTo(0, y); ctx.quadraticCurveTo(W / 2, y + (i % 2 ? 4 : -4), W, y); ctx.stroke(); }
  ctx.strokeStyle = '#222'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-5, ft); ctx.quadraticCurveTo(W / 2, ft - 5, W + 5, ft + 1); ctx.stroke();
  // window
  ctx.lineWidth = 4; ctx.fillStyle = '#bfe6ff';
  const wx = W * 0.07, wy = H * 0.07, ww = 120, wh = 105;
  ctx.fillRect(wx, wy, ww, wh); ctx.strokeRect(wx, wy, ww, wh);
  ctx.beginPath(); ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh); ctx.moveTo(wx, wy + wh / 2); ctx.lineTo(wx + ww, wy + wh / 2); ctx.stroke();
  // shelf with bottles
  const sx = W * 0.93 - 140, sy = H * 0.18;
  [['#6ec6ff', 14, 48], ['#ffd93b', 58, 38], ['#6cbf4b', 100, 55]].forEach(([c, dx, h]) => {
    ctx.fillStyle = c; ctx.fillRect(sx + dx, sy - h, 28, h); ctx.strokeRect(sx + dx, sy - h, 28, h);
  });
  ctx.fillStyle = '#ffc47e'; ctx.fillRect(sx, sy, 140, 12); ctx.strokeRect(sx, sy, 140, 12);
}
function drawItem(it, size, alpha = 1) {
  const img = IMG[artName(it.type, it.colour) + '-dirty'];         // everything on the floor is dirty
  if (!img.complete) return;
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(it.x, it.y); ctx.rotate(it.rot);
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
}
function drawBasket() {
  const b = G.basket, w = L.basketW(), h = L.basketH(), rim = L.rimY() + b.bob;
  ctx.fillStyle = 'rgba(0,0,0,.12)';
  ctx.beginPath(); ctx.ellipse(b.x, L.rimY() + h + 6, w * 0.45, 10, 0, 0, 7); ctx.fill();
  const sq = Math.sin(b.squash * Math.PI) * 0.12;
  ctx.save(); ctx.translate(b.x, rim + h); ctx.scale(1 + sq, 1 - sq);
  const art = w * scale / Math.min(window.devicePixelRatio || 1, 2) < 110 ? IMG['basket-small'] : IMG.basket;
  if (art.complete) ctx.drawImage(art, -w / 2, -h - h * 0.14, w, w * 0.8);
  ctx.restore();
  // target sign above the basket
  const s = clamp(w * 0.5, 54, 80), cy = rim - s * 0.95;
  ctx.lineWidth = 4; ctx.strokeStyle = '#222';
  blob(b.x, cy, s * 0.62, s * 0.55, '#fff');
  const icon = IMG[artName(G.target, G.targetColour)];
  if (icon.complete) ctx.drawImage(icon, b.x - s * 0.42, cy - s * 0.42, s * 0.84, s * 0.84);
}
function draw() {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  drawRoom();
  const size = L.itemSize(), now = performance.now();
  drawBasket();
  G.leftovers.forEach(l => drawItem(l, size, Math.min(1, l.life * 2)));
  G.items.forEach(it => {
    ctx.lineWidth = 3; ctx.strokeStyle = 'transparent';
    blob(it.x, it.y + size * 0.36, size * 0.42, size * 0.13, 'rgba(0,0,0,.1)');
    if (it === G.selected) {
      const p = 1 + Math.sin(now / 130) * 0.06;
      ctx.strokeStyle = '#ff2f7d'; ctx.lineWidth = 5; ctx.setLineDash([10, 7]);
      blob(it.x, it.y, size * 0.62 * p, size * 0.62 * p, 'rgba(255,217,59,.55)');
      ctx.setLineDash([]);
    }
    const grow = it.born ? Math.min(1, (now - it.born) / 250) : 1;
    drawItem(it, size * grow);
  });
  drawAim();
  if (G.flight) drawItem(G.flight, Math.min(size, L.basketW() * 0.85));   // never bigger than the basket
  drawSparks();
  ctx.textAlign = 'center'; ctx.font = 'bold 34px "Comic Sans MS","Chalkboard SE",sans-serif'; ctx.lineJoin = 'round';
  G.popups.forEach(p => {
    const x = clamp(p.x, 130, W - 130), y = p.y - (1.2 - p.life) * 50;
    ctx.globalAlpha = Math.min(1, p.life * 2);
    ctx.lineWidth = 7; ctx.strokeStyle = '#fff'; ctx.strokeText(p.text, x, y);
    ctx.fillStyle = p.color; ctx.fillText(p.text, x, y);
    ctx.globalAlpha = 1;
  });
}

/* ---------- main loop (fixed physics step) ---------- */
const STEP = 1 / 120;
let lastFrame = performance.now(), acc = 0;
function frame(now) {
  const dt = Math.min(0.1, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  if (G) {
    if (G.mode === 'playing') {
      acc += dt;
      while (acc >= STEP && G.mode === 'playing') {
        acc -= STEP;
        G.time -= STEP;
        if (G.time <= 0) { endGame(); break; }
        updateBasket(STEP);
        updateFlight(STEP);
        G.leftovers.forEach(l => { l.life -= STEP; });
        G.popups.forEach(p => { p.life -= STEP; });
        updateSparks(STEP);
      }
      G.leftovers = G.leftovers.filter(l => l.life > 0);
      G.popups = G.popups.filter(p => p.life > 0);
      if (G.mode !== 'over') updateHud();
      if (G.charging) showPower(currentPower());
    } else acc = 0;
    draw();
  }
  requestAnimationFrame(frame);
}

/* ---------- events ---------- */
for (let i = 1; i <= CONFIG.maxPower; i++) {
  const bar = document.createElement('i'); bar.style.height = (35 + i * 6.5) + '%'; $('meter').appendChild(bar);
}
$('startBtn').addEventListener('click', startGame);
$('howStart').addEventListener('click', startGame);
$('againBtn').addEventListener('click', startGame);
$('howBtn').addEventListener('click', () => { $('howModal').classList.remove('hidden'); $('howModal').querySelector('.scroll').scrollTop = 0; });
$('howClose').addEventListener('click', () => $('howModal').classList.add('hidden'));
$('continueBtn').addEventListener('click', closeMessage);
$('msgAgain').addEventListener('click', startGame);
$('msgModal').querySelector('.scroll').addEventListener('scroll', updateMoreHint);
addEventListener('resize', () => { if (G && G.mode === 'message') updateMoreHint(); });
document.querySelectorAll('.sound-btn').forEach(b => b.addEventListener('click', () => { Sound.unlock(); Sound.toggle(); b.blur(); }));

canvas.addEventListener('pointerdown', e => {
  e.preventDefault();
  const r = canvas.getBoundingClientRect();
  selectAt((e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height);
});

const btn = $('powerBtn');
btn.addEventListener('pointerdown', e => {
  if (e.button > 0) return;
  e.preventDefault();
  try { btn.setPointerCapture(e.pointerId); } catch (err) {}   // release still counts if the finger slides off
  startCharge();
});
btn.addEventListener('pointerup', e => { e.preventDefault(); releaseCharge(); });
btn.addEventListener('pointercancel', cancelCharge);           // e.g. incoming call: no accidental throw
addEventListener('keydown', e => {
  if (e.code !== 'Space' || !G || G.mode !== 'playing') return;
  e.preventDefault();
  if (!e.repeat) startCharge();
});
addEventListener('keyup', e => { if (e.code === 'Space' && G && G.charging) { e.preventDefault(); releaseCharge(); } });
addEventListener('blur', cancelCharge);
document.addEventListener('visibilitychange', () => { if (document.hidden) cancelCharge(); Sound.syncMusic(); lastFrame = performance.now(); });
['contextmenu', 'selectstart', 'gesturestart', 'dblclick'].forEach(t => document.addEventListener(t, e => e.preventDefault()));
document.addEventListener('touchmove', e => { if (!e.target.closest('.scroll')) e.preventDefault(); }, { passive: false });
new ResizeObserver(resize).observe($('stage'));

Sound.init();
requestAnimationFrame(frame);
