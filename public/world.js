// The cutaway building: one room per project, stations for each kind of work.
import { CAST } from './cast.js';
import { px, shade, rand, block, person, cubelet, text, textWidth, signText } from './sprites.js';

export const ROOM_H = 62, SLAB = 10, WALL = 6;
const DESK = 42, SKY = 50, GROUND = 26;
export const SKIES = [[0, '#0d1230', '#1d2450', '#33366b'], [5, '#1b2150', '#4a4180', '#a86a8a'], [7, '#4f8ac0', '#94bddb', '#f6cfa0'], [10, '#4a9ada', '#7cc0ea', '#b9e2f2'], [16, '#4a94d0', '#8bc2e0', '#e8d9b0'], [18, '#3b3f80', '#b0607c', '#f2a25c'], [20, '#141a40', '#2e2f68', '#5a4680'], [24, '#0d1230', '#1d2450', '#33366b']];
const THEMES = [
  { wall: '#5a4a5e', kind: 'brick', slab: '#8a6a48', sign: '#c99a5b' },
  { wall: '#3f5a63', kind: 'plank', slab: '#6f7f86', sign: '#a9c0c4' },
  { wall: '#66553d', kind: 'plank', slab: '#a5834f', sign: '#e0bd7b' },
  { wall: '#465a45', kind: 'speckle', slab: '#7d8a5c', sign: '#bccf8d' },
  { wall: '#6b4a42', kind: 'brick', slab: '#9a7a68', sign: '#e3b193' },
  { wall: '#4a4d72', kind: 'speckle', slab: '#7a7fae', sign: '#b9bdf0' },
];
export const STATION = { read: 'shelf', run: 'machine', web: 'scope', browse: 'scope', film: 'film', plan: 'board', needs: 'crate' };
const POSE = { read: 'hold', edit: 'type', run: 'type', web: 'stand', browse: 'stand', film: 'type', plan: 'stand', think: 'think', delegate: 'wave', needs: 'wave', done: 'cheer', failed: 'down', idle: 'sleep' };
export const BUSY = new Set(['read', 'edit', 'run', 'web', 'browse', 'film', 'plan', 'think', 'delegate']);
export const hash = s => { let h = 5; for (const c of s) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h; };

// ?hour=21 previews another time of day.
const pretend = new URLSearchParams(globalThis.location?.search || '').get('hour');
export const clock = () => { const d = new Date(); if (pretend) d.setHours(+pretend || 0, 0, 0, 0); return d; };

export class World {
  constructor(canvas, still) {
    this.canvas = canvas; this.still = still;
    this.back = document.createElement('canvas'); this.actors = new Map(); this.rooms = []; this.films = new Set(); this.key = '';
    this.start();
  }

  start() { this.c = this.canvas.getContext('2d'); }

  layout(agents, cssW, cssH) {
    const groups = new Map();
    for (const a of agents) {
      if (!groups.has(a.cwd)) groups.set(a.cwd, { key: a.cwd, name: a.project, agents: [] });
      groups.get(a.cwd).agents.push(a);
      if (a.kind === 'film' || a.steps.some(s => s.kind === 'film')) this.films.add(a.cwd);
    }
    const list = [...groups.values()].sort((a, b) => b.agents.length - a.agents.length || (a.key < b.key ? -1 : 1));
    const key = [cssW, cssH, ...list.map(g => g.key + g.agents.map(a => a.id) + this.films.has(g.key))].join('|');
    if (key === this.key) return false;
    this.key = key;
    const need = g => 118 + g.agents.length * DESK + (this.films.has(g.key) ? 26 : 0);
    const pack = W => {
      const floors = [];
      for (const g of list) {
        const w = need(g) + WALL, f = floors.find(f => f.used + w <= W - 16 - WALL);
        if (f) { f.rooms.push(g); f.used += w; } else floors.push({ rooms: [g], used: w });
      }
      return floors;
    };
    const { S, W, floors } = this.fit(list, pack, cssW, cssH);
    this.S = S; this.W = W;
    const tower = floors.length * (ROOM_H + SLAB);
    this.H = Math.max(Math.floor(cssH / S), SKY - 12 + tower + GROUND);
    this.groundY = this.H - GROUND; this.roofY = this.groundY - tower;
    this.x0 = 8; this.x1 = this.W - 8;
    this.rooms = [];
    // Emptier floors go on top, so the tower looks settled.
    floors.reverse().forEach((f, i) => {
      const y = this.roofY + i * (ROOM_H + SLAB) + SLAB, spare = (this.x1 - this.x0 - WALL - f.used) / f.rooms.length;
      let x = this.x0 + WALL;
      f.rooms.forEach((g, j) => {
        const w = j === f.rooms.length - 1 ? this.x1 - WALL - x : Math.floor(need(g) - 0 + spare);
        const r = { ...g, x, y, w, floor: y + ROOM_H, st: {}, desks: new Map() };
        const spots = ['shelf', 'board', ...g.agents.map(a => a.id), 'crate', ...(this.films.has(g.key) ? ['film'] : []), 'machine', 'scope'];
        const size = s => ({ shelf: 24, board: 26, crate: 18, film: 26, machine: 24, scope: 24 }[s] || DESK);
        const gap = Math.max(0, (w - spots.reduce((n, s) => n + size(s), 0)) / (spots.length + 1));
        let sx = x + gap;
        for (const s of spots) { const at = Math.round(sx + size(s) / 2); (size(s) === DESK ? r.desks.set(s, at) : r.st[s] = at); sx += size(s) + gap; }
        this.rooms.push(r); x += w + WALL;
      });
    });
    // Colours go by project, not position, so a room looks the same in any window size.
    const taken = new Set();
    for (const r of [...this.rooms].sort((a, b) => a.key < b.key ? -1 : 1)) {
      let i = hash(r.key) % THEMES.length;
      for (let n = 0; taken.has(i) && n < THEMES.length; n++) i = (i + 1) % THEMES.length;
      taken.add(i); r.theme = THEMES[i];
    }
    this.snap = true;
    this.resized(cssW, cssH);
    return true;
  }

  // Largest zoom at which the whole office fits. Half steps stay crisp on Retina screens.
  fit(list, pack, cssW, cssH) {
    const step = (globalThis.devicePixelRatio || 1) >= 2 ? .5 : 1;
    for (let S = 4; ; S -= step) {
      const floors = pack(Math.floor(cssW / S));
      const fits = SKY - 12 + floors.length * (ROOM_H + SLAB) + GROUND <= cssH / S && floors.every(f => f.used <= cssW / S - 16);
      if (fits || S <= 2) return { S, W: Math.floor(cssW / S), floors };
    }
  }
  resized() {
    for (const cv of [this.canvas, this.back]) { cv.width = this.W; cv.height = this.H; }
    this.canvas.style.width = this.W * this.S + 'px'; this.canvas.style.height = this.H * this.S + 'px';
    this.paintedFor = null;
  }
  // Where to pin a character's button and bubble: css x, css top, css pixels per unit.
  screen(m) { return { x: m.x * this.S, top: m.top * this.S, s: this.S }; }
  destroy() {}

  update(agents) {
    const seen = new Set();
    for (const a of agents) {
      seen.add(a.id);
      const room = this.rooms.find(r => r.key === a.cwd); if (!room) continue;
      let m = this.actors.get(a.id);
      const desk = room.desks.get(a.id), st = STATION[a.kind];
      const spot = st ? room.st[st] - (st === 'crate' ? 0 : 9) : desk - 8;
      if (!m) this.actors.set(a.id, m = { x: spot, dir: 1 });
      if (m.room && m.room !== room.key) m.x = spot;
      Object.assign(m, { a, room: room.key, r: room, desk, spot, y: room.floor });
    }
    for (const id of this.actors.keys()) if (!seen.has(id)) this.actors.delete(id);
    // Two at one station stand side by side.
    const at = new Map();
    for (const m of this.actors.values()) { const k = m.room + m.spot, n = at.get(k) || 0; at.set(k, n + 1); m.goal = m.spot - n * 13; if (this.snap) m.x = m.goal; }
    this.snap = false;
  }

  // ---- everything that rarely changes is painted once ----
  paintBack(now) {
    const c = this.back.getContext('2d'), h = now.getHours() + now.getMinutes() / 60;
    const s = SKIES.filter(k => k[0] <= h).pop(), bands = [s[1], s[2], s[3]];
    this.night = h < 6 || h >= 18.5;
    const horizon = this.groundY;
    bands.forEach((b, i) => px(c, b, 0, Math.round(horizon * i / 3), this.W, Math.ceil(horizon / 3) + 1));
    for (let i = 1; i < 3; i++) for (let x = 0; x < this.W; x += 4) { const y = Math.round(horizon * i / 3); px(c, bands[i], x, y - 2, 2, 2); px(c, bands[i - 1], x + 2, y, 2, 2); }
    const r = rand(99);
    if (this.night) for (let i = 0; i < 70; i++) px(c, r() < .3 ? '#fff' : '#9aa6dd', r() * this.W | 0, r() * horizon * .7 | 0);
    const dayT = this.night ? ((h + 5.5) % 24) / 11.5 : (h - 6) / 12.5, sx = 20 + dayT * (this.W - 56), sy = 24 - Math.sin(dayT * Math.PI) * 17;
    if (this.night) { px(c, '#f1ecd2', sx, sy, 14, 14); px(c, '#d5cfae', sx + 3, sy + 3, 4, 3); px(c, '#d5cfae', sx + 9, sy + 8, 3, 3); }
    else { px(c, '#ffe9a0', sx - 1, sy - 1, 18, 18); px(c, '#fff6d0', sx + 1, sy + 1, 14, 14); }
    // far hills, in steps
    for (const [col, base, amp, f] of [[shade(bands[2], -.3), 34, 14, .021], [shade(bands[2], -.5), 18, 10, .034]])
      for (let x = 0; x < this.W; x += 8) { const t = Math.round((base + Math.sin(x * f + base) * amp) / 4) * 4; px(c, col, x, horizon - t - 26, 8, t + 26); }
    // ground
    for (let x = 0; x < this.W; x += 16) for (let y = horizon; y < this.H; y += 16) block(c, x, y, 16, 16, y > horizon + 24 ? '#6a6a72' : '#7d5a3c', 'speckle', x + y);
    for (let x = 0; x < this.W; x++) { const d = 4 + (hash('g' + x) % 3); px(c, hash('c' + (x >> 1)) % 3 ? '#5f9a45' : '#74b054', x, horizon, 1, d); }
    // building shell
    const L = this.x0, R = this.x1;
    for (let y = this.roofY; y < horizon; y += 16) { block(c, L, y, WALL, Math.min(16, horizon - y), '#6d6470', 'brick', 3); block(c, R - WALL, y, WALL, Math.min(16, horizon - y), '#6d6470', 'brick', 4); }
    for (const rm of this.rooms) this.paintRoom(c, rm);
    // roof: parapet, sign, chimney
    block(c, L - 3, this.roofY, R - L + 6, SLAB, '#7b6f78', 'brick', 9); px(c, '#a89aa4', L - 3, this.roofY, R - L + 6, 1);
    for (let x = L - 3; x < R; x += 12) { px(c, '#7b6f78', x, this.roofY - 4, 6, 4); px(c, '#a89aa4', x, this.roofY - 4, 6, 1); }
    const T = 'AGENT OFFICE', tw = textWidth(T), tx = L + 10;
    px(c, '#4a3a30', tx + 3, this.roofY - 9, 2, 9); px(c, '#4a3a30', tx + tw + 2, this.roofY - 9, 2, 9);
    px(c, '#5d3d24', tx - 3, this.roofY - 20, tw + 14, 14); px(c, '#8c623e', tx - 3, this.roofY - 21, tw + 14, 14); px(c, '#c99a5b', tx - 3, this.roofY - 21, tw + 14, 1);
    text(c, T, tx + 5, this.roofY - 17, '#2c1c14'); text(c, T, tx + 4, this.roofY - 18, '#fff2d0');
    this.chimney = { x: R - 30, y: this.roofY - 16 }; block(c, R - 34, this.roofY - 16, 10, 16, '#8a5648', 'brick', 14); px(c, '#b8796a', R - 35, this.roofY - 17, 12, 2);
  }

  paintRoom(c, r) {
    const { x, y, w, floor, theme: T } = r;
    for (let i = 0; i < w; i += 16) for (let j = 0; j < ROOM_H; j += 16) block(c, x + i, y + j, Math.min(16, w - i), Math.min(16, ROOM_H - j), T.wall, T.kind, hash(r.key) + i + j);
    px(c, 'rgba(20,12,30,.28)', x, y, w, 3); px(c, 'rgba(20,12,30,.18)', x, y + 3, w, 3); px(c, 'rgba(20,12,30,.22)', x, floor - 5, w, 5);
    for (let i = -WALL; i < w + WALL; i += 16) block(c, x + i, floor, Math.min(16, w + WALL - i), SLAB, T.slab, 'plank', i + floor);
    px(c, shade(T.slab, .3), x, floor, w, 1);
    if (x + w + WALL < this.x1) block(c, x + w, y, WALL, ROOM_H, '#6d6470', 'brick', x);
    // sign
    let name = signText(r.name).trim(); while (textWidth(name) > w - 20) name = name.slice(0, -1);
    const sw = textWidth(name) + 8;
    r.signEnd = x + 5 + sw;
    px(c, '#3a2c28', x + 8, y, 1, 5); px(c, '#3a2c28', x + 3 + sw, y, 1, 5);
    px(c, shade(T.sign, -.35), x + 5, y + 5, sw, 11); px(c, T.sign, x + 5, y + 4, sw, 11); px(c, shade(T.sign, .35), x + 5, y + 4, sw, 1); text(c, name, x + 9, y + 6, '#2c1c18');
    const f = floor, st = r.st;
    { // bookshelf
      const s = st.shelf - 2; px(c, '#4f3624', s - 1, f - 34, 22, 34); px(c, '#6e4d33', s, f - 33, 20, 33); const q = rand(hash(r.key));
      for (let k = 0; k < 4; k++) { px(c, '#38261a', s + 1, f - 32 + k * 8, 18, 6); let bx = s + 1; while (bx < s + 17) { const bw = 1 + (q() * 2 | 0), bh = 4 + (q() * 2 | 0); px(c, ['#b5543c', '#4c7f9a', '#d3a546', '#6f8f56', '#8a5f9e', '#e0d6bc'][q() * 6 | 0], bx, f - 26 + k * 8 - bh, bw, bh); bx += bw + (q() < .15 ? 2 : 0); } }
    }
    { // notice board
      const b = st.board; px(c, '#4f3624', b - 11, f - 42, 26, 20); px(c, '#c9a06a', b - 10, f - 41, 24, 18);
      px(c, '#f4ecd0', b - 8, f - 39, 6, 6); px(c, '#ffd35c', b, f - 38, 5, 5); px(c, '#9fd6e6', b + 7, f - 39, 5, 6); px(c, '#f4a9b4', b - 7, f - 31, 5, 5); px(c, '#f4ecd0', b + 1, f - 31, 9, 6); for (let i = 0; i < 3; i++) px(c, '#8a7a5a', b + 2, f - 30 + i * 2, 6, 1);
    }
    { // the crate to stand on when someone needs you
      const k = st.crate; block(c, k - 8, f - 9, 16, 9, '#a87845', 'plank', 5); px(c, '#6b4a2a', k - 8, f - 9, 1, 9); px(c, '#6b4a2a', k + 7, f - 9, 1, 9); px(c, '#d0a068', k - 8, f - 9, 16, 1);
    }
    { // telescope and globe
      const g = st.scope; px(c, '#6b4a2a', g + 3, f - 12, 2, 12); px(c, '#6b4a2a', g - 1, f - 4, 10, 2); px(c, '#6b4a2a', g - 1, f - 2, 2, 2); px(c, '#6b4a2a', g + 7, f - 2, 2, 2);
      px(c, '#c9983f', g - 1, f - 22, 12, 1); px(c, '#3f86b8', g - 1, f - 21, 10, 9); px(c, '#69a85a', g, f - 20, 4, 3); px(c, '#69a85a', g + 4, f - 16, 4, 3); px(c, '#8fc6e6', g + 6, f - 20, 2, 1);
    }
    if (st.film) { const v = st.film; px(c, '#22262e', v - 2, f - 26, 15, 10); px(c, '#3a4150', v - 1, f - 25, 13, 8); px(c, '#151820', v + 1, f - 23, 5, 5); px(c, '#7fd0e8', v + 2, f - 22, 2, 2); px(c, '#22262e', v - 1, f - 32, 6, 6); px(c, '#22262e', v + 6, f - 32, 6, 6); px(c, '#6a7284', v + 1, f - 30, 2, 2); px(c, '#6a7284', v + 8, f - 30, 2, 2); px(c, '#5a4632', v + 5, f - 16, 2, 16); px(c, '#5a4632', v + 1, f - 4, 10, 1); }
    for (const [, d] of r.desks) { // each agent's own desk
      px(c, '#5a3f2a', d + 2, f - 11, 18, 2); px(c, '#8a6238', d + 1, f - 12, 20, 2); px(c, '#5a3f2a', d + 3, f - 10, 2, 10); px(c, '#5a3f2a', d + 17, f - 10, 2, 10);
      px(c, '#2a2d38', d + 7, f - 24, 12, 10); px(c, '#2a2d38', d + 11, f - 14, 4, 2); px(c, '#101319', d + 8, f - 23, 10, 8);
      px(c, '#39404f', d - 13, f - 14, 2, 10); px(c, '#39404f', d - 13, f - 6, 10, 2); px(c, '#23272f', d - 9, f - 4, 2, 4);
    }
  }

  // ---- per frame ----
  frame(t, dt) {
    if (!this.rooms.length && !this.W) return;
    const now = clock(), stamp = this.key + now.getHours() + '.' + (now.getMinutes() / 10 | 0);
    if (this.paintedFor !== stamp) { this.paintBack(now); this.paintedFor = stamp; }
    const c = this.c, T = this.still ? 0 : t;
    c.drawImage(this.back, 0, 0);
    const actors = [...this.actors.values()];
    // clouds behind the roofline
    for (let i = 0; i < 4; i++) { const w = 26 + i * 9, x = (T * (1.2 + i * .5) + i * 137) % (this.W + 80) - 60, y = 6 + i * 8 % 22; c.globalAlpha = this.night ? .16 : .8; if (y + 9 < this.roofY - 4) { px(c, '#fff', x, y + 3, w, 5); px(c, '#fff', x + 6, y, w - 16, 3); } c.globalAlpha = 1; }
    // beacon: the one thing you can spot from across the room
    for (const m of actors) if (m.a.kind === 'needs' && Math.abs(m.x - m.goal) < 2) {
      const p = this.still ? .5 : .5 + Math.sin(t * 3) * .5, x = Math.round(m.goal);
      c.globalAlpha = .13 + p * .06; // Full strength in its own room and above the roof; only a hint through floors between,
      // so nobody upstairs looks as if they were the one asking.
      const a = c.globalAlpha, open = [[0, this.roofY], [m.r.y, ROOM_H]];
      for (const [y, h] of open) { c.globalAlpha = a + .06; px(c, '#ffc23d', x - 9, y, 18, h); c.globalAlpha = a + .14; px(c, '#ffe08a', x - 5, y, 10, h); }
      if (m.r.y > this.roofY + SLAB) { c.globalAlpha = .1; px(c, '#ffe08a', x - 1, this.roofY, 2, m.r.y - this.roofY); }
      c.globalAlpha = 1; px(c, '#ffc23d', x - 9, this.roofY - 1, 18, 2);
      for (let i = 0; i < 4; i++) px(c, '#fff3c4', x - 7 + (i * 37 % 14), this.roofY - 4 - (T * 26 + i * 53) % (this.roofY - 4), 1, 3);
    }
    if (actors.some(m => m.a.kind === 'run')) for (let i = 0; i < 4; i++) { const k = (T * .5 + i / 4) % 1; c.globalAlpha = .6 * (1 - k); px(c, '#e6e0e6', this.chimney.x + Math.sin(k * 5 + i) * 3, this.chimney.y - 4 - k * 24, 4 + k * 4, 4 + k * 4); c.globalAlpha = 1; }
    for (const r of this.rooms) this.liveRoom(c, r, actors.filter(m => m.r === r), T);
    for (const m of actors) this.actor(c, m, t, dt);
  }

  liveRoom(c, r, here, t) {
    const f = r.floor, using = k => here.some(m => STATION[m.a.kind] === k && Math.abs(m.x - m.goal) < 2);
    const s = r.st.machine; // the command machine
    const on = using('machine');
    px(c, '#4a4e58', s - 2, f - 26, 20, 26); px(c, '#6a707e', s - 1, f - 25, 18, 24); px(c, '#4a4e58', s + 1, f - 12, 14, 10);
    px(c, on ? '#ff9a3a' : '#2a2430', s + 2, f - 11, 12, 8);
    if (on) for (let i = 0; i < 5; i++) { const h = 2 + (Math.floor(t * 9 + i * 2.3) % 4); px(c, '#ffd75c', s + 3 + i * 2, f - 3 - h, 2, h); }
    for (let i = 0; i < 3; i++) px(c, on && Math.floor(t * 6) % 3 === i ? '#ffe27a' : '#39404a', s + 2 + i * 5, f - 21, 3, 3);
    const lever = on ? Math.floor(t * 4) % 2 : 0; px(c, '#c9ced8', s - 4, f - 20 + lever * 3, 2, 8); px(c, '#e8743b', s - 5, f - 22 + lever * 3, 4, 3);
    if (using('scope')) { px(c, '#fff', r.st.scope + (t * 6 | 0) % 9, f - 18, 1, 4); for (let i = 0; i < 3; i++) { const k = (t * .8 + i / 3) % 1; c.globalAlpha = 1 - k; px(c, '#9fe0ff', r.st.scope + 4 - k * 8, f - 24 - k * 12, 2, 2); c.globalAlpha = 1; } }
    if (r.st.film && using('film')) { c.globalAlpha = .28; c.fillStyle = '#fff3c0'; c.beginPath(); c.moveTo(r.st.film + 14, f - 21); c.lineTo(r.st.film + 30, f - 34); c.lineTo(r.st.film + 30, f - 8); c.fill(); c.globalAlpha = 1; px(c, Math.floor(t * 2) % 2 ? '#ff6a4d' : '#7a2c22', r.st.film - 2, f - 24, 2, 2); }
    for (const m of here) { // monitor glow
      const k = m.a.kind; if (!BUSY.has(k) || STATION[k]) continue;
      const d = m.desk; px(c, '#16324a', d + 8, f - 23, 10, 8);
      for (let i = 0; i < 4; i++) px(c, ['#7fe0d0', '#ffd35c', '#9fc4ff', '#f4a9b4'][(i + (t * 2 | 0)) % 4], d + 9 + i % 2, f - 22 + i * 2, 3 + (i * 5 + (t * 3 | 0)) % 5, 1);
    }
    // lights: warm when someone is at work, dim when everyone rests
    const lit = here.some(m => m.a.kind !== 'idle');
    const n = Math.max(1, Math.round(r.w / 110));
    for (let i = 0; i < n; i++) { const lx = Math.round(r.x + r.w * (i + 1) / (n + 1)) + 20; if (lx > r.x + r.w - 6 || lx < r.signEnd + 5) continue; px(c, '#3a2c28', lx, r.y, 1, 4); px(c, lit ? '#ffe9a8' : '#6a6070', lx - 3, r.y + 4, 7, 5); if (lit) { c.globalAlpha = .09; px(c, '#ffe9a8', lx - 16, r.y + 9, 33, ROOM_H - 9); px(c, '#ffe9a8', lx - 9, r.y + 9, 19, ROOM_H - 9); c.globalAlpha = 1; } }
    if (!lit) { c.globalAlpha = .34; px(c, '#0e1026', r.x, r.y, r.w, ROOM_H); c.globalAlpha = 1; }
  }

  actor(c, m, t, dt) {
    const { a } = m, C = CAST[a.persona], dist = m.goal - m.x;
    let pose = POSE[a.kind] || 'stand';
    if (this.still) m.x = m.goal;
    else if (Math.abs(dist) > 1) { m.x += Math.sign(dist) * Math.min(Math.abs(dist), dt * 34 * C.pace); m.dir = Math.sign(dist); pose = 'walk'; }
    if (pose !== 'walk') { m.x = m.goal; m.dir = 1; }
    m.moving = pose === 'walk';
    const onCrate = a.kind === 'needs' && !m.moving, y = m.y - (onCrate ? 9 : 0);
    m.top = y - 27;
    c.globalAlpha = .3; px(c, '#0a0810', m.x - 6, m.y - (onCrate ? 10 : 1), 12, 2); c.globalAlpha = 1;
    person(c, a.persona, m.x, y, { pose, t: this.still ? .3 : t * (m.moving ? C.pace : 1) + hash(a.id) % 7, dir: m.dir, mood: a.oops || a.kind === 'failed' ? 'hurt' : a.kind === 'done' ? 'happy' : 'ok' });
    const T = this.still ? .4 : t, X = Math.round(m.x), top = Math.round(m.top);
    if (a.kind === 'idle') for (let i = 0; i < 3; i++) { const k = (T * .35 + i / 3) % 1; c.globalAlpha = 1 - k; const zx = X + 7 + k * 8, zy = top + 4 - k * 14; px(c, '#dfe6ff', zx, zy, 3, 1); px(c, '#dfe6ff', zx + 1, zy + 1); px(c, '#dfe6ff', zx, zy + 2, 3, 1); c.globalAlpha = 1; }
    if (a.kind === 'think' && !m.moving) for (let i = 0; i < 3; i++) if (Math.floor(T * 3) % 4 > i || this.still) px(c, '#fff', X + 7 + i * 3, top + 2, 2, 2);
    if (a.kind === 'done') { px(c, '#6b4a2a', X + 9, top + 1, 1, 25); px(c, '#59b6f0', X + 10, top + 1, 11, 8); px(c, '#fff', X + 12, top + 5, 2, 2); px(c, '#fff', X + 14, top + 6, 1, 1); px(c, '#fff', X + 15, top + 4, 2, 2); px(c, '#fff', X + 17, top + 3, 2, 2); }
    if (a.kind === 'failed') for (let i = 0; i < 3; i++) { const k = (T * .4 + i / 3) % 1; c.globalAlpha = .7 * (1 - k); px(c, '#5a5560', X - 4 + i * 5, m.y - 12 - k * 16, 4, 4); c.globalAlpha = 1; }
    if (a.oops) { px(c, '#8fd0f0', X + 7, top + 3, 2, 3); px(c, '#ff8a5c', X - 9, top + 1, 2, 2); px(c, '#ff8a5c', X - 11, top - 1, 2, 2); }
    a.helpers.forEach((_, i) => cubelet(c, C.accent, m.x - 14 - i * 11, m.y - 3 - (i % 2) * 7, T, i));
  }
}
