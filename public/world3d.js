// The same office as a voxel dollhouse on a floating island. Layout, stations and
// behaviour come from world.js; this file adds depth, light and a camera.
import { CAST } from './cast.js';
import { shade, rand, strokes, textWidth, signText } from './sprites.js';
import { World, ROOM_H, SLAB, WALL, STATION, BUSY, SKIES, hash, clock } from './world.js';
import { Renderer, Batch, KIND, ID, linear, move, turnX, turnY, turnZ, grow, mat4, lens, ortho, look } from './voxel.js';
import { person3, cubelet3 } from './people3d.js';

const D = 46, FOV = .5, HOME = { yaw: -.36, pitch: .2, zoom: 1 };
const POSE = { read: 'hold', edit: 'type', run: 'type', web: 'point', browse: 'point', film: 'type', plan: 'point', think: 'think', delegate: 'wave', needs: 'wave', done: 'cheer', failed: 'down', idle: 'sleep' };
const FACING = { read: -.15, edit: 1, run: .75, web: .7, browse: .7, film: .85, plan: .6, think: .85, delegate: .2, failed: .4, idle: 1.15 };
const SPOT_Z = { shelf: 18, board: 17, machine: 13, scope: 15, film: 17, crate: 22 }, SEATED = new Set(['edit', 'think', 'idle']);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;

export class World3D extends World {
  start() {
    this.gl = new Renderer(this.canvas);
    this.fixed = new Batch(6000); this.live = new Batch(2500); this.glass = new Batch(300);
    this.cam = { ...HOME }; this.aim = { ...HOME }; this.lit = new Map(); this.deep = true;
  }
  destroy() { this.gl.gl.getExtension('WEBGL_lose_context')?.loseContext(); }

  update(agents) {
    super.update(agents);
    // Readers stand to the right of the shelf here, where the side wall can't hide them.
    for (const m of this.actors.values()) if (STATION[m.a.kind] === 'shelf') m.goal += (m.spot - m.goal) * 2 + 24;
  }

  // ---- camera ----
  orbit(dx, dy) { this.aim.yaw = clamp(this.aim.yaw - dx * .005, -1.05, 1.05); this.aim.pitch = clamp(this.aim.pitch + dy * .004, -.02, .95); }
  dolly(k) { this.aim.zoom = clamp(this.aim.zoom * k, .28, 1.5); }
  home() { this.aim = { ...HOME }; }
  get moved() { return ['yaw', 'pitch', 'zoom'].some(k => Math.abs(this.aim[k] - HOME[k]) > .02); }
  get gliding() { return ['yaw', 'pitch', 'zoom'].some(k => Math.abs(this.aim[k] - this.cam[k]) > .001); }

  // Try building widths and keep the one that fills the window best.
  fit(list, pack, cssW, cssH) {
    let best = null;
    for (let W = 230; W <= 760; W += 15) {
      const floors = pack(W); if (floors.some(f => f.used > W - 16)) continue;
      const S = Math.min(cssW / (W + 70), cssH / (floors.length * (ROOM_H + SLAB) + 78));
      if (!best || S > best.S) best = { S, W, floors };
    }
    return best || { S: 1, W: 760, floors: pack(760) };
  }
  resized(cssW, cssH) {
    const r = Math.min(globalThis.devicePixelRatio || 1, 1.75); // enough for crisp edges without heating the laptop
    this.cssW = cssW; this.cssH = cssH; this.canvas.width = Math.round(cssW * r); this.canvas.height = Math.round(cssH * r);
    this.canvas.style.width = cssW + 'px'; this.canvas.style.height = cssH + 'px'; this.ratio = r;
    this.X = x => x - this.W / 2; this.Y = y => this.groundY - y + SLAB; this.top = this.groundY - this.roofY + SLAB; // stands on its foundation
    this.paintedFor = null; this.fitted = null;
  }
  placeCamera(sway) {
    const { cam } = this, yaw = cam.yaw + sway, asp = this.cssW / this.cssH, P = lens(FOV, asp, 20, 4000);
    const view = (yaw, pitch, dist, at) => mat4(P, look([at[0] + Math.sin(yaw) * Math.cos(pitch) * dist, at[1] + Math.sin(pitch) * dist, at[2] + Math.cos(yaw) * Math.cos(pitch) * dist], at));
    if (!this.fitted) { // closest distance at which the whole building is in frame from the home angle
      const at = [0, this.top / 2 + 5, D / 2], pts = []; let lo = 100, hi = 3500;
      for (const x of [this.x0 - this.W / 2, this.x1 - this.W / 2]) for (const y of [-6, this.top + 24]) for (const z of [0, D]) pts.push([x, y, z]);
      for (let i = 0; i < 24; i++) { const d = (lo + hi) / 2, M = view(HOME.yaw, HOME.pitch, d, at), ok = pts.every(p => { const [x, y] = project(M, p); return Math.abs(x) < .95 && y < .88 && y > -.9; }); if (ok) hi = d; else lo = d; }
      this.fitted = { d: hi, at };
    }
    // Zooming in leans toward the featured agent, so you arrive somewhere interesting.
    const f = this.actors.get(this.focus), k = clamp((1 - cam.zoom) * 1.6, 0, 1), home = this.fitted.at, to = f ? [this.X(f.x), this.Y(f.y) + 22, 18] : home;
    this.at = (this.at || home).map((v, i) => mix(v, mix(home[i], to[i], k), this.still || this.snapCam ? 1 : .08)); this.snapCam = false;
    this.view = view(yaw, cam.pitch, this.fitted.d * cam.zoom, this.at); this.yaw = yaw;
  }
  screen(m) {
    const at = [this.X(m.x), this.Y(m.top), m.z ?? 20], a = project(this.view || new Float32Array(16), at), b = project(this.view || new Float32Array(16), [at[0], at[1] - 10, at[2]]);
    const y = v => (1 - v) / 2 * this.cssH;
    return { x: (a[0] + 1) / 2 * this.cssW, top: y(a[1]), s: Math.max(.5, (y(b[1]) - y(a[1])) / 10) };
  }

  // ---- scenery: rebuilt only when the layout or the hour changes ----
  build(now) {
    const b = this.fixed; b.clear();
    const h = now.getHours() + now.getMinutes() / 60, s = SKIES.filter(k => k[0] <= h).pop();
    this.night = h < 6 || h >= 18.5; const dusk = !this.night && (h < 8 || h > 16.5);
    const day = this.night ? ((h + 5.5) % 24) / 11.5 : (h - 6) / 12.5;
    this.sky = { a: s[1], b: s[2], c: s[3], day }; for (const k of 'abc') this.sky[k] = linear(this.sky[k]).map(v => v ** (1 / 2.2));
    const dir = [mix(-.62, .5, day), .74, .62], l = Math.hypot(...dir); this.sun = dir.map(v => v / l);
    this.env = this.night ? { uSunC: [.12, .16, .34], uSkyC: [.1, .12, .26], uGroundC: [.05, .05, .1], lamp: 1.6 }
      : dusk ? { uSunC: [1.2, .74, .42], uSkyC: [.42, .4, .56], uGroundC: [.2, .15, .14], lamp: .85 } : { uSunC: [1.08, 1, .82], uSkyC: [.5, .56, .66], uGroundC: [.24, .2, .16], lamp: .55 };
    this.posts = [];
    this.island(b);
    if (this.rooms.length) { for (const r of this.rooms) this.furnish(b, r); this.roof(b); }
    this.gl.upload(b, this.gl.gl.STATIC_DRAW);
  }

  island(b) {
    const RX = this.W / 2 + 62, z0 = -64, z1 = D + 74, cz = (z0 + z1) / 2, RZ = (z1 - z0) / 2, n = (i, j) => (hash(i + 'i' + j) % 100) / 100;
    for (let i = Math.floor(-RX / 16); i < RX / 16; i++) for (let j = Math.floor(z0 / 16); j < z1 / 16; j++) {
      const x = i * 16, z = j * 16, d = (Math.abs(x + 8) / RX) ** 3.2 + (Math.abs(z + 8 - cz) / RZ) ** 3.2; if (d > .82 + n(i, j) * .3) continue;
      b.span(x, -5, z, x + 16, 0, z + 16, n(i, j) > .5 ? '#6a9f50' : '#64974b', { kind: KIND.grass });
      b.span(x, -18, z, x + 16, -5, z + 16, '#7d5a3c', { kind: KIND.speckle });
      const deep = Math.round((14 + (1 - Math.min(1, d)) * 52 * (.55 + n(j, i) * .6)) / 8) * 8; b.span(x, -18 - deep, z, x + 16, -18, z + 16, n(i, j) > .8 ? '#5f5f6b' : '#74747e', { kind: KIND.speckle });
    }
    if (!this.rooms.length) return;
    const L = this.X(this.x0), R = this.X(this.x1), r = rand(41);
    // path, pond, lamp posts, letterbox
    for (let i = 0; i < 9; i++) b.span(-9 + (i % 2) * 2, 0, D + 6 + i * 7, 9 + (i % 2) * 2, .8, D + 11.5 + i * 7, i % 3 ? '#b3a68c' : '#a0947c', { kind: KIND.speckle });
    const px = L + 34; b.span(px - 26, 0, D + 22, px + 22, 1.6, D + 54, '#8f8a86', { kind: KIND.speckle }); b.span(px - 23, .4, D + 25, px + 19, 2, D + 51, '#3f8fc0', { glow: .12 }); for (const [x, z] of [[-12, 34], [6, 42], [10, 31]]) b.span(px + x, 2, D + z, px + x + 5, 2.5, D + z + 4, '#5fae52'); b.span(px - 9, 2.5, D + 35, px - 7, 4, D + 37, '#f2a9c4');
    for (const x of [-20, 20, R - 14]) { b.span(x - 1, 0, D + 34, x + 1, 24, D + 36, '#3b3540'); b.span(x - 3, 24, D + 32, x + 3, 30, D + 38, '#ffe3a0', { glow: this.night ? 1 : .35 }); b.span(x - 4, 30, D + 31, x + 4, 31.5, D + 39, '#3b3540'); this.posts.push([x, 26, D + 35]); }
    b.span(29, 0, D + 24, 31, 11, D + 26, '#5a4030'); b.span(26, 11, D + 21, 34, 17, D + 29, '#c8473a'); b.span(34, 14, D + 23, 35, 20, D + 24, '#ffd35c');
    // trees keep to the sides and back, clear of the view into the rooms
    const tree = (x, z, h, c) => { b.span(x - 3, 0, z - 3, x + 3, h, z + 3, '#6d4c30', { kind: KIND.speckle }); b.span(x - 13, h - 4, z - 13, x + 13, h + 10, z + 13, c, { kind: KIND.grass }); b.span(x - 8, h + 10, z - 8, x + 8, h + 19, z + 8, shade(c, .08), { kind: KIND.grass }); };
    tree(L - 30, 12, 30, '#4c8f3f'); tree(L - 26, D + 38, 20, '#e09ab8'); tree(R + 28, 22, 26, '#4c8f3f'); tree(R + 24, -34, 40, '#5b9a45'); tree(L - 12, -38, 44, '#5b9a45'); tree(R + 32, D + 40, 18, '#d9a441');
    for (let i = 0; i < 70; i++) { const x = mix(L - 40, R + 40, r()), z = r() < .72 ? D + 10 + r() * 52 : -20 - r() * 34; if (Math.abs(x) < 15 || (Math.abs(x - px) < 28 && z > D + 18)) continue; const c = ['#f4d35e', '#ef8fb0', '#ffffff', '#9fb8ff'][r() * 4 | 0], t = r(); if (t < .45) { b.span(x, 0, z, x + .8, 3.4, z + .8, '#4f8f3c'); b.span(x - .9, 3.4, z - .9, x + 1.7, 5.4, z + 1.7, c); } else b.span(x, 0, z, x + 1, 2 + t * 3, z + 1, '#7dbd58'); }
    for (const [x, z, s] of [[L + 104, D + 9, 8], [R - 40, D + 12, 9], [R - 28, D + 9, 6], [60, D + 11, 7]]) b.span(x, 0, z, x + s * 1.6, s, z + s, '#4f9142', { kind: KIND.grass });
  }

  furnish(b, r) {
    const T = r.theme, x0 = this.X(r.x), x1 = x0 + r.w, f = this.Y(r.floor), c = f + ROOM_H, first = r.x === this.x0 + WALL, last = r.x + r.w + WALL >= this.x1, S = (...a) => b.span(...a), W = this.W / 2;
    const wood = '#8a6238', dark = '#5a3f2a', wallC = shade(T.wall, .16);
    S(x0, f, -4, x1, c, 0, wallC, { kind: KIND[T.kind] });
    S(x0 - (first ? WALL : 3), f - SLAB, -4, x1 + (last ? WALL : 3), f, D, T.slab, { kind: KIND.plank });
    S(x0, f, 0, x1, f + 3, .8, shade(T.slab, -.25)); // skirting
    const bricks = '#756b79';
    if (first) { S(x0 - WALL, f, -4, x0, c, 30, bricks, { kind: KIND.brick }); S(x0 - WALL, f, D - 6, x0, c, D, bricks, { kind: KIND.brick }); }
    if (last) { S(x1, f, -4, x1 + WALL, c, 30, bricks, { kind: KIND.brick }); S(x1, f, D - 6, x1 + WALL, c, D, bricks, { kind: KIND.brick }); }
    else S(x1, f, -4, x1 + WALL, c, 24, bricks, { kind: KIND.brick });
    // project name on the front of the floor
    let name = signText(r.name).trim(); while (textWidth(name) > r.w - 16) name = name.slice(0, -1);
    const sw = textWidth(name) + 8; S(x0 + 4, f - 9.6, D, x0 + 4 + sw, f - .2, D + 1.4, T.sign, { glow: this.night ? .6 : 0 });
    for (const [x, y, n] of strokes(name)) S(x0 + 8 + x, f - 2.4 - y, D + 1.4, x0 + 8 + x + n, f - 1.4 - y, D + 1.9, '#2c1c18');
    // rug
    const mid = (x0 + x1) / 2, rw = Math.min(r.w * .5, 120); S(mid - rw / 2, f, 27, mid + rw / 2, f + .5, 42, shade(T.sign, -.35)); S(mid - rw / 2 + 2, f + .1, 29, mid + rw / 2 - 2, f + .7, 40, shade(T.sign, -.12));
    const st = Object.fromEntries(Object.entries(r.st).map(([k, v]) => [k, v - W])), q = rand(hash(r.key));
    { const s = st.shelf - 10; S(s - 1, f, 0, s + 21, f + 40, 2, dark); for (const x of [s - 1, s + 20]) S(x, f, 2, x + 1.5, f + 40, 10, dark);
      for (let k = 0; k < 5; k++) { S(s, f + k * 9.4, 2, s + 20.5, f + k * 9.4 + 1.4, 10, '#6e4d33'); if (k === 4) break; let x = s + 1; while (x < s + 17.5) { const w = 1.4 + q() * 1.4, hh = 4.6 + q() * 2.4, y = f + k * 9.4 + 1.4; if (q() < .1) { S(x, y, 4, x + 3.4, y + 3.4, 8, ['#e0c25a', '#7fc0b0'][q() * 2 | 0]); x += 4; continue; } S(x, y, 3, x + w, y + hh, 8.4 + q(), ['#b5543c', '#4c7f9a', '#d3a546', '#6f8f56', '#8a5f9e', '#e0d6bc'][q() * 6 | 0]); x += w + .15; } } S(s + 5, f + 39, 3, s + 11, f + 43, 8, '#c9744a'); S(s + 6, f + 43, 4, s + 10, f + 48, 7, '#5fa04c', { kind: KIND.grass }); }
    { const s = st.board; S(s - 13, f + 22, 0, s + 15, f + 46, 1.4, dark); S(s - 11.5, f + 23.5, 1.4, s + 13.5, f + 44.5, 1.9, '#c9a06a', { kind: KIND.speckle }); for (const [x, y, w, h, c] of [[-9, 37, 7, 6, '#f4ecd0'], [0, 38, 5, 5, '#ffd35c'], [7, 36, 5, 7, '#9fd6e6'], [-8, 27, 6, 6, '#f4a9b4'], [1, 26, 10, 7, '#f4ecd0']]) { S(s + x, f + y, 1.9, s + x + w, f + y + h, 2.4, c); S(s + x + w / 2 - .5, f + y + h - 1.4, 2.4, s + x + w / 2 + .5, f + y + h - .4, 3.2, '#c8322b'); } for (let i = 0; i < 3; i++) S(s + 2.5, f + 27.6 + i * 1.8, 2.4, s + 9.5, f + 28.4 + i * 1.8, 2.6, '#8a7a5a'); }
    { const s = st.crate; S(s - 8, f, 14, s + 8, f + 9, 30, '#a87845', { kind: KIND.plank }); for (const x of [-8.4, 6.6]) for (const z of [13.6, 28.6]) S(s + x, f, z, s + x + 1.8, f + 9.3, z + 1.8, '#6b4a2a'); S(s - 8.4, f + 7.6, 13.6, s + 8.4, f + 9.3, 14.6, '#6b4a2a'); S(s - 8.4, f + 7.6, 29.4, s + 8.4, f + 9.3, 30.4, '#6b4a2a'); }
    { const s = st.machine; S(s - 2, f, 1, s + 19, f + 30, 17, '#5b616d', { kind: KIND.speckle }); S(s - 3, f, .5, s + 20, f + 3, 18, '#3f434d'); S(s - 3, f + 29, .5, s + 20, f + 32, 18, '#3f434d'); S(s + 11, f + 32, 4, s + 17, c, 10, '#4d525d', { kind: KIND.speckle }); S(s + 1, f + 4, 17, s + 16, f + 15, 17.8, '#3a3e47'); S(s + 1, f + 18, 17, s + 16, f + 27, 17.6, '#2b2f38'); }
    { const s = st.scope + 5; S(s - 6, f, 7, s + 6, f + 2, 19, dark); S(s - 1.2, f + 2, 11.8, s + 1.2, f + 9, 14.2, wood); S(s - 7.6, f + 15, 12.4, s - 6.6, f + 17, 13.6, '#c9983f'); S(s + 6.6, f + 15, 12.4, s + 7.6, f + 17, 13.6, '#c9983f'); S(s - 7.6, f + 8.4, 12.4, s + 7.6, f + 9.4, 13.6, '#c9983f'); for (const x of [-7.6, 6.6]) S(s + x, f + 9, 12.4, s + x + 1, f + 16, 13.6, '#c9983f'); }
    if (st.film != null) { const s = st.film + 5; for (const [x, z] of [[-5, 12], [5, 12], [0, 22]]) b.box(turnZ(turnX(move(ID, s + x / 2, f + 9, 16.5 + (z - 16) / 3), (16 - z) * -.045), x * .035), 0, 0, 0, 1.3, 19, 1.3, dark); S(s - 7, f + 18, 11, s + 6, f + 28, 21, '#2d323d'); S(s + 6, f + 20, 13, s + 10, f + 26, 19, '#1b1e26'); S(s + 10, f + 21, 14, s + 10.6, f + 25, 18, '#7fd0e8', { glow: .5 }); }
    for (const [, d0] of r.desks) {
      const d = d0 - W; S(d + 1, f + 11, 7, d + 21, f + 13, 24, wood, { kind: KIND.plank }); for (const [x, z] of [[2, 8], [18, 8], [2, 21], [18, 21]]) S(d + x, f, z, d + x + 2, f + 11, z + 2, dark); S(d + 12, f + 5, 9, d + 18, f + 11, 21, shade(wood, -.12));
      const m = turnY(move(ID, d + 14, f + 13, 14), -.95); b.box(m, 0, 1.2, 0, 2, 2.4, 2, '#2a2d38'); b.box(m, 0, .4, 0, 7, .8, 5, '#2a2d38'); b.box(m, 0, 7.6, 0, 14, 10.4, 1.8, '#2a2d38'); b.box(m, 0, 7.7, .95, 12.4, 8.8, .2, '#12161f');
      b.box(turnY(move(ID, d + 5.6, f + 13.4, 15), -.4), 0, 0, 0, 4, .8, 9, '#d8d4c8'); const mug = ['#d9572f', '#4c7f9a', '#8fd07a', '#e2c04a'][q() * 4 | 0]; S(d + 5, f + 13, 21, d + 7.6, f + 16, 23.4, mug); if (q() < .6) { S(d + 16, f + 13, 19, d + 20.5, f + 14.4 + q() * 2, 23.5, '#f0e8d4'); }
      S(d - 12, f + 4.6, 10.6, d - 3.6, f + 6, 19.4, '#46506a'); S(d - 13.4, f + 5, 10.6, d - 12, f + 17, 19.4, '#46506a'); S(d - 8.6, f + 1, 14.2, d - 7, f + 4.6, 15.8, '#2b303c'); S(d - 12, f, 14, d - 3.6, f + 1, 16, '#2b303c'); S(d - 8.8, f, 10.8, d - 6.8, f + 1, 19.2, '#2b303c');
      if (Math.abs(d + 4 - st.board) > 28 && Math.abs(d + 4 - st.shelf) > 22) { S(d - 9, f + 27, 0, d + 17, f + 50, 1.4, '#d9cdb4'); S(d - 7, f + 29, .4, d + 15, f + 48, 1.7, this.night ? '#2c3a78' : '#a8d8f0', { glow: this.night ? .55 : .8 }); S(d + 3.4, f + 29, 1.4, d + 4.6, f + 48, 2.2, '#d9cdb4'); S(d - 7, f + 38, 1.4, d + 15, f + 39.2, 2.2, '#d9cdb4'); S(d - 10, f + 25.6, 0, d + 18, f + 27, 3.6, '#e8dfc8'); }
    }
    const pot = x1 - 9; S(pot - 3.6, f, 32, pot + 3.6, f + 7, 39.2, '#b8654a'); for (const [x, y, z, s] of [[0, 9, 0, 7], [-2, 14, 1, 5], [2.4, 16, -1, 5], [0, 19, 0, 4]]) S(pot + x - s / 2, f + y - 2, 35.6 + z - s / 2, pot + x + s / 2, f + y + s - 2, 35.6 + z + s / 2, y % 2 ? '#57a04a' : '#4a8f42', { kind: KIND.grass });
    // lamps hang here; whether they shine is decided every frame
    r.lamps = []; const n = Math.max(1, Math.round(r.w / 100)); for (let i = 0; i < n; i++) { const x = x0 + r.w * (i + .5) / n; r.lamps.push(x); S(x - .4, c - 5, 25.6, x + .4, c, 26.4, '#2b2630'); S(x - 4.6, c - 7, 21.4, x + 4.6, c - 5, 30.6, '#3b3540'); }
  }

  roof(b) {
    const L = this.X(this.x0), R = this.X(this.x1), t = this.top, S = (...a) => b.span(...a), c = '#7b6f78', e = '#a89aa4', o = { kind: KIND.brick };
    S(L - 3, t - SLAB, -7, R + 3, t, D + 3, c, o); S(L - 3.4, t, -7.4, R + 3.4, t + 1.2, D + 3.4, e);
    for (let x = L - 3; x < R; x += 12) { S(x, t + 1.2, D - 1, x + 6, t + 6, D + 3, c, o); S(x, t + 1.2, -7, x + 6, t + 6, -3, c, o); }
    for (let z = 5; z < D - 6; z += 12) { S(L - 3, t + 1.2, z, L + 1, t + 6, z + 6, c, o); S(R - 1, t + 1.2, z, R + 3, t + 6, z + 6, c, o); }
    const T = 'AGENT OFFICE', w = textWidth(T), x = L + 12; for (const p of [x + 4, x + w + 2]) S(p, t, 24, p + 2.4, t + 12, 26.4, '#4a3a30');
    S(x - 2, t + 9, 26, x + w + 10, t + 24, 29, '#8c623e', { kind: KIND.plank }); S(x - 3, t + 23, 25.6, x + w + 11, t + 24.6, 29.6, '#c99a5b'); S(x - 3, t + 8.4, 25.6, x + w + 11, t + 10, 29.6, '#c99a5b');
    for (const [i, y, n] of strokes(T)) S(x + 4 + i, t + 20 - y, 29, x + 4 + i + n, t + 21 - y, 30.2, '#ffefc4', { glow: this.night ? .95 : .3 });
    this.chimney = [R - 26, t + 22, 8]; S(R - 32, t, 2, R - 20, t + 20, 14, '#8a5648', o); S(R - 33.5, t + 19, .5, R - 18.5, t + 22, 15.5, '#b8796a');
    // rooftop life
    const g = mix(L, R, .56); S(g, t + 1, 4, g + 34, t + 6, 16, '#6d4c30', { kind: KIND.plank }); for (let i = 0; i < 6; i++) { S(g + 2 + i * 5.4, t + 6, 6 + i % 2 * 3, g + 5.4 + i * 5.4, t + 10 + i % 3 * 2, 10 + i % 2 * 3, i % 2 ? '#5fa84e' : '#4a8f42', { kind: KIND.grass }); S(g + 3 + i * 5.4, t + 10 + i % 3 * 2, 7 + i % 2 * 3, g + 4.6 + i * 5.4, t + 11.6 + i % 3 * 2, 8.6 + i % 2 * 3, ['#e2543c', '#f4d35e', '#ef8fb0'][i % 3]); }
    const a = mix(L, R, .76); S(a, t + 1, 20, a + 18, t + 11, 34, '#aeb6bd', { kind: KIND.speckle }); S(a + 2, t + 3, 34, a + 10, t + 9, 34.6, '#5d666e');
  }

  // ---- every frame ----
  frame(t, dt) {
    if (!this.W) return;
    const now = clock(), stamp = this.key + now.getHours() + '.' + (now.getMinutes() / 20 | 0);
    if (this.paintedFor !== stamp) { this.build(now); this.paintedFor = stamp; }
    const T = this.still ? 0 : t, k = this.still ? 1 : 1 - Math.exp(-dt * 9);
    for (const a of ['yaw', 'pitch', 'zoom']) this.cam[a] = mix(this.cam[a], this.aim[a], k);
    this.placeCamera(this.moved ? 0 : Math.sin(T * .16) * .03);
    const b = this.live, g = this.glass; b.clear(); g.clear();
    const actors = [...this.actors.values()], env = { ...this.env, roomSize: [ROOM_H, D], rooms: [], lamps: [], glows: [], glowColors: [] };
    const glow = (x, y, z, s, c) => { if (env.glows.length < 48) { env.glows.push(x, y, z, s); env.glowColors.push(...c); } };
    this.rooms.slice(0, 16).forEach((r, i) => {
      const here = actors.filter(m => m.r === r), on = here.some(m => m.a.kind !== 'idle') ? 1 : .1, was = this.lit.get(r.key) ?? on, lit = this.still ? on : mix(was, on, Math.min(1, dt * 3));
      this.lit.set(r.key, lit); const f = this.Y(r.floor), x0 = this.X(r.x); env.rooms.push(x0, x0 + r.w, f, lit * this.env.lamp);
      for (const x of r.lamps) { b.box(ID, x, f + ROOM_H - 8.4, 26, 6.6, 3, 6.6, lit > .5 ? '#ffe7a6' : '#6a6070', { glow: lit > .5 ? 1 : 0 }); if (env.lamps.length < 128) env.lamps.push(x, f + ROOM_H - 11, 26, i); }
      this.liveRoom3(b, r, here, T, f, glow);
    });
    for (const [x, y, z] of this.posts) if (this.night) glow(x, y, z, .9, [1, .74, .4]);
    for (const m of actors) this.actor3(b, g, m, t, dt, glow);
    // clouds drift behind and beside the island
    for (let i = 0; i < 9; i++) { const x = ((T * (2 + i % 3) + i * 211) % 1500) - 750, y = 40 + (i * 83) % 260, z = -260 - (i * 67) % 240, w = 50 + (i * 29) % 60, o = { glow: this.night ? .05 : .72, alpha: 1 }; b.box(ID, x, y, z, w, 12, 26, '#ffffff', o); b.box(ID, x - w * .08, y + 10, z, w * .55, 10, 20, '#ffffff', o); b.box(ID, x + w * .2, y - 7, z + 4, w * .5, 7, 18, '#ffffff', o); }
    if (actors.some(m => m.a.kind === 'run') && this.chimney) for (let i = 0; i < 6; i++) { const p = (T * .35 + i / 6) % 1, [x, y, z] = this.chimney; g.box(turnY(move(ID, x + Math.sin(p * 5 + i) * 5 + p * 8, y + 3 + p * 44, z), p * 3 + i), 0, 0, 0, 5 + p * 9, 5 + p * 9, 5 + p * 9, '#e9e4ea', { alpha: .75 * (1 - p), glow: this.night ? .3 : .6 }); }
    const R = Math.hypot(this.W / 2 + 70, this.top * .6 + 60), c = [0, this.top * .45, D / 2], sunView = mat4(ortho(R, R, 10, 1400), look(c.map((v, i) => v + this.sun[i] * 700), c));
    this.gl.upload(b); this.gl.upload(g);
    const w = this.canvas.width, h = this.canvas.height, pan = [-this.yaw * .5, (this.cam.pitch - HOME.pitch) * .45];
    this.gl.render({ solid: [this.fixed, b], glass: [g], view: this.view, sun: this.sun, sunView, env, sky: { ...this.sky, night: +this.night, px: 4 * this.ratio, time: T, pan, orb: [w * (.14 + this.sky.day * .66) - (this.yaw - HOME.yaw) * w * .6, h * (.84 + Math.sin(this.sky.day * Math.PI) * .07) + (this.cam.pitch - HOME.pitch) * h * .6, 22 * this.ratio, 0] } });
  }

  liveRoom3(b, r, here, t, f, glow) {
    const W = this.W / 2, using = k => here.some(m => STATION[m.a.kind] === k && Math.abs(m.x - m.goal) < 2);
    { const s = r.st.machine - W, on = using('machine'); b.box(ID, s + 8.5, f + 9.5, 17.9, 12, 8, .4, on ? '#ff8a2e' : '#17151c', { glow: on ? .95 : 0 });
      if (on) { for (let i = 0; i < 6; i++) { const h = 2.5 + (Math.floor(t * 9 + i * 2.3) % 4) * 1.3; b.box(ID, s + 3.4 + i * 2, f + 5.6 + h / 2, 18.4, 1.8, h, .8, i % 2 ? '#ffd75c' : '#ffb23a', { glow: 1 }); } glow(s + 8.5, f + 10, 24, .95 + Math.sin(t * 11) * .12, [1.5, .62, .2]); }
      for (let i = 0; i < 3; i++) { const l = on && Math.floor(t * 6) % 3 === i; b.box(ID, s + 4 + i * 4.6, f + 22.5, 17.9, 3, 3, .8, l ? '#ffe27a' : '#4a505c', { glow: l ? 1 : 0 }); }
      const lever = turnX(move(ID, s - 3.4, f + 14, 10), on ? Math.sin(t * 8) * .5 : -.4); b.box(lever, 0, 5, 0, 1.4, 11, 1.4, '#c9ced8'); b.box(lever, 0, 11, 0, 3, 3, 3, '#e8743b'); }
    { const s = r.st.scope - W + 5, on = using('scope'), m = turnZ(turnY(move(ID, s, f + 16, 13), t * (on ? 2.4 : .25)), .3), sea = '#3f86b8', o = { glow: on ? .35 : .05 };
      b.box(m, 0, 0, 0, 10, 10, 10, sea, o); for (const [w, h, d] of [[12, 6.6, 6.6], [6.6, 12, 6.6], [6.6, 6.6, 12]]) b.box(m, 0, 0, 0, w, h, d, sea, o);
      for (const [x, y, z, w, h, d] of [[4, 1, 2, 3, 5, 4], [-4, 2, -1, 3, 4, 5], [0, 1, 4.6, 4, 4, 3.4], [1, -1, -4.6, 5, 4, 3.4], [0, 5, 0, 5, 2.8, 4]]) b.box(m, x, y, z, w, h, d, '#69a85a', o);
      if (on) { glow(s, f + 20, 24, .5, [.35, .8, 1.2]); for (let i = 0; i < 5; i++) { const p = (t * .6 + i / 5) % 1, a = i * 2.4 + t; b.box(ID, s + Math.cos(a) * 9, f + 14 + p * 22, 13 + Math.sin(a) * 9, 1.6 * (1 - p), 1.6 * (1 - p), 1.6 * (1 - p), '#9fe0ff', { glow: 1 }); } } }
    if (r.st.film != null) { const s = r.st.film - W + 5, on = using('film'); for (const [x, k] of [[-4, 1], [3.6, 1.2]]) { const m = turnZ(move(ID, s + x, f + 32, 16), on ? -t * 4 * k : 0); b.box(m, 0, 0, 0, 7, 7, 2.6, '#20242d'); b.box(turnZ(m, .785), 0, 0, 0, 7, 7, 2.5, '#20242d'); for (const a of [0, 2.1, 4.2]) b.box(turnZ(m, a), 0, 2, 1.4, 1.7, 1.7, .4, '#8b94a8'); } b.box(ID, s - 5, f + 26, 21.2, 1.6, 1.6, .8, on && Math.floor(t * 2) % 2 ? '#ff5a3d' : '#6a2c24', { glow: on ? .9 : 0 }); if (on) { glow(s + 18, f + 23, 18, .7, [1.2, 1.05, .7]); this.glass.box(turnZ(move(ID, s + 17, f + 23, 16), .0), 0, 0, 0, 12, 8, 7, '#fff3c0', { alpha: .16, glow: 1 }); } }
    for (const m of here) { const k = m.a.kind; if (!BUSY.has(k) || STATION[k]) continue; // a lit monitor for whoever is at their desk
      const d = m.desk - W, s = turnY(move(ID, d + 14, f + 13, 14), -.95); b.box(s, 0, 7.7, 1.1, 12.4, 8.8, .2, '#17395a', { glow: .9 });
      for (let i = 0; i < 4; i++) { const w = 3 + (i * 5 + Math.floor(t * 3)) % 7; b.box(s, -5.2 + w / 2 + (i % 2), 10.6 - i * 2, 1.3, w, 1, .2, ['#7fe0d0', '#ffd35c', '#9fc4ff', '#f4a9b4'][(i + Math.floor(t * 2)) % 4], { glow: 1 }); }
      glow(d + 6, f + 22, 20, .3, [.4, .75, 1.1]); }
  }

  actor3(b, g, m, t, dt, glow) {
    const { a } = m, C = CAST[a.persona], st = STATION[a.kind], seated = SEATED.has(a.kind), seed = hash(a.id), dist = m.goal - m.x, gz = seated ? 15 : st ? SPOT_Z[st] : 31;
    if (m.z == null || this.still) { m.z = gz; m.x = m.goal; m.face = null; }
    const far = Math.abs(m.goal - m.x) > 9, wantZ = far ? 35 + seed % 6 : gz, dz = wantZ - m.z, v = dt * 38 * C.pace;
    let pose = POSE[a.kind] || 'stand', face = a.kind === 'needs' || a.kind === 'done' ? this.yaw : FACING[a.kind] ?? .2;
    m.moving = Math.abs(m.goal - m.x) > .6 || Math.abs(dz) > .6;
    if (m.moving) {
      const sx = far && m.z < 28 ? 0 : clamp(m.goal - m.x, -v, v), sz = clamp(dz, -v, v); // step out from the furniture first, then along the aisle
      m.x += sx; m.z += sz; face = Math.atan2(sx, sz); pose = 'walk';
    } else { m.x = m.goal; m.z = gz; }
    m.face ??= face; let turn = face - m.face; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); m.face += this.still ? turn : turn * Math.min(1, dt * 9);
    const crate = a.kind === 'needs' && !m.moving, lift = crate ? 9.3 : 0; m.up = this.still ? lift : mix(m.up ?? lift, lift, Math.min(1, dt * 12));
    m.top = m.y - m.up - (a.kind === 'failed' && !m.moving ? 14 : a.kind === 'idle' && !m.moving ? 26 : a.persona === 'witch' ? 38 : 33);
    const X = this.X(m.x), Y = this.Y(m.y) + m.up, T = this.still ? .3 : t, tt = (this.still ? .3 : t * (m.moving ? C.pace : 1)) + seed % 7;
    const mood = a.oops || a.kind === 'failed' ? 'hurt' : a.kind === 'done' ? 'happy' : a.kind === 'needs' ? 'wow' : 'ok';
    // seated and working people glance out at you now and then
    const peek = seated && a.kind !== 'idle' && Math.sin(T * .5 + seed) > .75 ? -.8 : 0; m.peek = mix(m.peek || 0, peek, Math.min(1, dt * 6));
    person3(b, turnY(move(ID, X, Y, m.z), m.face), a.persona, { pose, t: tt, mood, turn: m.peek });
    const board = (x, y, s = 1) => grow(turnY(move(ID, X + Math.cos(this.yaw) * x, Y + y, m.z - Math.sin(this.yaw) * x), this.yaw), s); // faces the camera
    if (a.kind === 'idle' && !m.moving) for (let i = 0; i < 3; i++) { const p = (T * .28 + i / 3) % 1, z = board(9 + p * 9 + Math.sin(p * 7) * 1.5, 24 + p * 20, .7 + p * .5), o = { alpha: Math.min(1, 2.4 * (1 - p)), glow: 1 }; g.box(z, 0, 2, 0, 4.4, 1.1, 1, '#e6ecff', o); g.box(turnZ(z, .8), 0, 0, 0, 4, 1.1, 1, '#e6ecff', o); g.box(z, 0, -2, 0, 4.4, 1.1, 1, '#e6ecff', o); }
    if (a.kind === 'think' && !m.moving) for (let i = 0; i < 3; i++) b.box(board(8 + i * 4, 29 + Math.max(0, Math.sin(T * 5 - i)) * 2.4), 0, 0, 0, 2.4, 2.4, 2.4, '#ffffff', { glow: .9 });
    if (a.kind === 'done' && !m.moving) { const p = board(12, 0); b.box(p, 0, 17, 0, 1.2, 34, 1.2, '#7a5636'); for (let i = 0; i < 5; i++) b.box(p, 2.2 + i * 3, 28.5, Math.sin(T * 5 + i) * .8, 3.05, 10, .9, '#3fa0e6', { glow: .25 }); for (const [x, y] of [[4, 28], [5.6, 26.4], [7.2, 25], [8.8, 27], [10.4, 29], [12, 31]]) b.box(p, x, y, 1.5, 2, 2, .7, '#ffffff', { glow: .7 }); }
    if (a.kind === 'failed') for (let i = 0; i < 4; i++) { const p = (T * .4 + i / 4) % 1; g.box(turnY(move(ID, X - 5 + i * 4, Y + 10 + p * 26, m.z), p * 3), 0, 0, 0, 5 + p * 4, 5 + p * 4, 5 + p * 4, '#4a4650', { alpha: .7 * (1 - p) }); }
    if (a.oops) for (let i = 0; i < 4; i++) b.box(turnZ(board(Math.cos(i * 1.57 + T * 4) * 10, 32 + Math.sin(i * 1.57 + T * 4) * 3), T * 6), 0, 0, 0, 2.2, 2.2, 1, '#ffd35c', { glow: .9 });
    if (crate) { // the beacon: full strength in its own room and above the roof
      const p = this.still ? .5 : .5 + Math.sin(t * 3) * .5, y0 = this.Y(m.y) + 9, own = this.Y(m.r.y), z = m.z, sky = this.top + 420, A = '#ffc23d', B = '#ffe9a8', M = turnY(move(ID, X, 0, z), T * .4);
      const col = (y, h, k) => { g.box(M, 0, (y + h) / 2, 0, 9, h - y, 9, B, { alpha: (.34 + p * .14) * k, glow: 1 }); g.box(turnY(M, .5), 0, (y + h) / 2, 0, 17, h - y, 17, A, { alpha: (.2 + p * .08) * k, glow: 1 }); };
      col(y0, own, 1); col(this.top + 1, sky, 1.15); b.box(ID, X, this.top + 1.4, z, 22, 1.6, 22, '#ffc23d', { glow: 1 });
      for (let i = 0; i < 10; i++) { const y = this.top + ((T * 40 + i * 43) % 400); b.box(ID, X + Math.cos(i * 2.4 + T) * 8, y, z + Math.sin(i * 2.4 + T) * 8, 1.6, 4, 1.6, '#fff3c4', { glow: 1 }); }
      glow(X, y0 + 26, z + 14, 1 + p * .4, [1.5, .95, .3]); glow(X, this.top + 14, z, 1.2, [1.5, .95, .3]);
    }
    a.helpers.forEach((_, i) => { const w = T * 1.1 + i * Math.PI * 2 / a.helpers.length, x = X + Math.cos(w) * 17, z = m.z + 4 + Math.sin(w) * 11; cubelet3(b, turnY(move(ID, x, Y + 14 + Math.sin(T * 3 + i * 1.7) * 2.5, z), this.yaw + Math.sin(T + i) * .4), C.accent, T + i); });
  }
}
function project(M, p) { const w = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15] || 1; return [(M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12]) / w, (M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13]) / w]; }
