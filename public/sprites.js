// All art is drawn from code, one pixel at a time. No image files.
import { CAST } from './cast.js';

export const px = (c, color, x, y, w = 1, h = 1) => { c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), w, h); };
export const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return '#' + [n >> 16, n >> 8 & 255, n & 255].map(v => f(v).toString(16).padStart(2, '0')).join('');
};
export const rand = seed => { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 >>> 0) / 4294967296); };

// ---------- 5x7 sign lettering ----------
const GLYPHS = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16], G: [14, 17, 16, 23, 17, 17, 14], H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 25, 21, 19, 17, 17, 17], O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 27, 17], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31], 0: [14, 17, 19, 21, 25, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14],
  2: [14, 17, 1, 6, 8, 16, 31], 3: [30, 1, 1, 14, 1, 1, 30], 4: [2, 6, 10, 18, 31, 2, 2], 5: [31, 16, 30, 1, 1, 17, 14],
  6: [6, 8, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 8, 8, 8], 8: [14, 17, 17, 14, 17, 17, 14], 9: [14, 17, 17, 15, 1, 2, 12],
  '-': [0, 0, 0, 14, 0, 0, 0], '.': [0, 0, 0, 0, 0, 12, 12], _: [0, 0, 0, 0, 0, 0, 31], '!': [4, 4, 4, 4, 4, 0, 4], '?': [14, 17, 1, 6, 4, 0, 4], '&': [12, 18, 20, 8, 21, 18, 13],
};
export const signText = s => s.toUpperCase().replace(/[^A-Z0-9 .!?&_-]/g, '');
export const textWidth = s => s.length * 6 - 1;
export function text(c, s, x, y, color) {
  c.fillStyle = color;
  for (const ch of s) {
    const g = GLYPHS[ch];
    if (g) g.forEach((r, j) => { for (let i = 0; i < 5; i++) if (r >> (4 - i) & 1) c.fillRect(x + i, y + j, 1, 1); });
    x += 6;
  }
}

// The same lettering as horizontal strokes [x, y, width], for building in 3D.
export function strokes(s) {
  const out = []; let x = 0;
  for (const ch of s) {
    (GLYPHS[ch] || []).forEach((r, j) => { for (let i = 0; i < 5; i++) if (r >> (4 - i) & 1) { let n = 1; while (i + n < 5 && r >> (4 - i - n) & 1) n++; out.push([x + i, j, n]); i += n; } });
    x += 6;
  }
  return out;
}

// ---------- blocks ----------
// Original procedural textures: speckle, courses, planks.
export function block(c, x, y, w, h, color, kind = 'speckle', seed = 1) {
  const r = rand(seed * 7919 + x * 31 + y * 17 + 5);
  px(c, color, x, y, w, h);
  if (kind === 'plank') {
    for (let j = 0; j < h; j += 4) { px(c, shade(color, -.22), x, y + j + 3, w, 1); for (let i = r() * 14 | 0; i < w; i += 16) px(c, shade(color, -.22), x + i, y + j, 1, 3); }
    for (let i = 0; i < w * h / 26; i++) px(c, shade(color, r() < .5 ? .08 : -.1), x + r() * (w - 3) | 0, y + r() * h | 0, 3, 1);
  } else if (kind === 'brick') {
    for (let j = 0; j < h; j += 4) { px(c, shade(color, -.25), x, y + j + 3, w, 1); for (let i = (j / 4 % 2) * 4; i < w; i += 8) px(c, shade(color, -.25), x + i, y + j, 1, 3); }
    for (let i = 0; i < w * h / 40; i++) px(c, shade(color, .09), x + r() * (w - 2) | 0, y + r() * h | 0, 2, 1);
  } else {
    for (let i = 0; i < w * h / 9; i++) px(c, shade(color, [.1, -.12, -.2, .05][r() * 4 | 0]), x + r() * (w - 1) | 0, y + r() * h | 0, 1 + (r() < .4), 1);
  }
}

// ---------- the little people: 16 wide, about 23 tall, (x, y) = feet centre ----------
const DARK = '#1b1720';
export function person(c, persona, x, y, { pose = 'stand', t = 0, dir = 1, mood = 'ok' } = {}) {
  const L = CAST[persona].look, step = Math.floor(t * 7) % 4;
  c.save(); c.translate(Math.round(x), Math.round(y)); if (dir < 0) c.scale(-1, 1);
  if (pose === 'down') { c.translate(-10, -3); c.rotate(Math.PI / 2); c.translate(0, -10); }
  const P = (col, X, Y, w, h) => px(c, col, X, Y, w, h);
  const walk = pose === 'walk', sleep = pose === 'sleep', up = pose === 'wave' || pose === 'cheer';
  const bob = walk ? (step % 2 ? -1 : 0) : pose === 'cheer' ? (step % 2 ? -3 : 0) : pose === 'wave' ? (step === 1 ? -2 : 0) : 0;
  const by = bob + (sleep ? 3 : 0);
  // legs
  const a = walk ? [0, 2, 0, -2][step] : 0;
  P(L.leg, -4 + a, -4 + (sleep ? 1 : 0), 3, 3); P(shade(L.leg, -.25), 1 - a, -4 + (sleep ? 1 : 0), 3, 3);
  P(DARK, -4 + a, -1, 4, 1); P(DARK, 1 - a, -1, 4, 1);
  c.translate(0, by);
  if (persona === 'chuuni') { P('#3b2560', -7, -11, 3, 8 + (walk && step % 2)); }
  // body
  P(L.top, -4, -11, 8, 7); P(shade(L.top, -.22), -4, -5, 8, 1); P(L.trim, -1, -11, 3, 2);
  if (persona === 'butler') { P('#f4f4f0', 0, -10, 2, 5); P('#a8323e', 0, -10, 2, 1); }
  if (persona === 'samurai') P('#a33b35', -4, -6, 8, 1);
  if (persona === 'robot') { P(L.trim, -1, -9, 3, 2); P('#58e0e8', 0, -9, 1, 1); }
  // arms
  const sleeve = shade(L.top, -.12);
  if (up) { const w = step % 2; P(sleeve, 4, -14 - w, 2, 5); P(L.skin, 4 + w, -17 - w, 2, 3); P(pose === 'cheer' ? sleeve : sleeve, -6, pose === 'cheer' ? -14 : -10, 2, 5); P(L.skin, -6, pose === 'cheer' ? -17 : -5, 2, 2); }
  else if (pose === 'type') { const w = step % 2; P(sleeve, 2, -9, 5, 2); P(L.skin, 7, -9 - w, 2, 2); P(L.skin, 6, -7 + w, 2, 1); }
  else if (pose === 'hold') { P(sleeve, 2, -9, 4, 2); P('#f3ead2', 5, -12, 5, 6); P('#a89a78', 6, -10, 3, 1); P('#a89a78', 6, -8, 3, 1); P(L.skin, 5, -7, 2, 2); }
  else if (pose === 'think') { P(sleeve, 3, -9, 2, 3); P(L.skin, 4, -11, 2, 3); P(sleeve, -6, -10, 2, 5); }
  else { const s = walk ? [0, 1, 0, -1][step] : 0; P(sleeve, -6 + s, -10, 2, 5); P(L.skin, -6 + s, -5, 2, 2); P(sleeve, 4 - s, -10, 2, 5); P(L.skin, 4 - s, -5, 2, 2); }
  // head
  c.translate(sleep ? 2 : 0, sleep ? 1 : 0);
  hairBack(P, L);
  P(shade(L.skin, -.12), -5, -20, 11, 9); P(L.skin, -4, -20, 10, 8);
  const blink = Math.floor(t * 2.2) % 11 === 0;
  if (persona === 'robot') { P('#22343a', -2, -17, 8, 4); if (!sleep) { P(L.eye, 0, -16, 2, blink ? 1 : 2); P(L.eye, 4, -16, 2, blink ? 1 : 2); } }
  else {
    for (const ex of [0, 4]) {
      if (ex === 4 && L.extra === 'eyepatch') { P(DARK, 3, -17, 3, 3); P(DARK, -4, -18, 9, 1); continue; }
      if (sleep || blink || mood === 'happy') P(DARK, ex - (mood === 'happy' ? 0 : 0), -15, 2, 1);
      else if (mood === 'hurt') { P(DARK, ex, -16, 1, 1); P(DARK, ex + 1, -15, 1, 1); }
      else { P('#fff', ex - 1, -17, 3, 3); P(L.eye, ex, -17, 2, 3); P(DARK, ex, -17, 2, 1); }
    }
    P('#e88f7d', 2, -13, 2, 1);
  }
  hairFront(P, L);
  c.restore();
}
function hairBack(P, L) {
  const H = L.hair, S = shade(H, -.25);
  if (L.style === 'twintails') { P(S, -9, -20, 3, 11); P(H, -9, -20, 2, 9); P(S, 6, -20, 3, 11); }
  if (L.style === 'wavy') { P(S, -7, -20, 3, 13); P(H, -8, -15, 2, 6); P(S, 5, -20, 3, 11); }
  if (L.style === 'long') { P(S, -7, -20, 4, 14); P(H, -7, -20, 2, 12); }
  if (L.style === 'bob') P(S, -7, -19, 3, 8);
}
function hairFront(P, L) {
  const H = L.hair, I = L.hairHi, S = shade(H, -.25);
  if (L.style !== 'none') { P(H, -6, -22, 12, 4); P(H, -6, -19, 3, 5); P(H, -2, -18, 2, 1); P(H, 3, -18, 2, 1); P(I, -3, -22, 5, 1); }
  if (L.style === 'spiky') { P(H, -6, -24, 2, 2); P(H, -2, -25, 3, 3); P(H, 3, -24, 2, 2); P(H, -8, -21, 2, 2); }
  if (L.style === 'messy') { P(H, -8, -23, 3, 3); P(H, -3, -24, 2, 2); P(H, 1, -25, 2, 3); P(H, 5, -23, 3, 2); P(H, -8, -18, 2, 2); }
  if (L.style === 'swoop') { P(H, 1, -19, 5, 3); P(S, -7, -20, 2, 7); P(I, 2, -21, 3, 1); }
  if (L.style === 'slick') { P(I, -5, -21, 9, 1); P(S, -6, -17, 2, 2); }
  if (L.style === 'topknot') { P(H, -3, -26, 4, 3); P('#a33b35', -3, -23, 4, 1); }
  if (L.style === 'none') { P(L.skin, -6, -21, 12, 2); P(shade(L.skin, .3), -5, -21, 9, 1); P(shade(L.skin, -.3), -6, -17, 1, 4); }
  if (L.extra === 'headband') { P('#c8322b', -6, -19, 12, 1); P('#c8322b', -9, -18, 3, 1); }
  if (L.extra === 'bow') { P('#ffd35c', -8, -22, 3, 2); P('#ffd35c', 5, -22, 3, 2); }
  if (L.extra === 'hood') { P(L.top, -7, -23, 13, 3); P(L.top, -7, -21, 2, 9); P(L.top, -7, -25, 3, 3); P(L.top, 3, -25, 3, 3); P(L.trim, -6, -24, 1, 1); P(L.trim, 4, -24, 1, 1); }
  if (L.extra === 'goggles') { P('#5a4632', -6, -21, 12, 1); P('#bfe9e2', 0, -22, 3, 3); P('#bfe9e2', 4, -22, 2, 3); P('#5a4632', 3, -22, 1, 3); }
  if (L.extra === 'monocle') P('#e2c04a', 3, -13, 1, 3);
  if (L.extra === 'scar') P('#b06a56', 1, -13, 1, 2);
  if (L.extra === 'star') { P('#ffd84d', -5, -22, 3, 3); P('#fff3b0', -4, -21, 1, 1); }
  if (L.extra === 'hat') { P('#33264a', -9, -21, 18, 2); P('#4a3566', -5, -25, 10, 4); P('#4a3566', -3, -28, 6, 3); P('#4a3566', -5, -30, 4, 2); P(L.trim, -5, -22, 10, 1); }
  if (L.extra === 'antenna') { P('#6b7c80', 0, -25, 1, 4); P('#ff6a4d', -1, -27, 3, 2); }
}

// A helper: a small floating cube with a face, in its boss's colour.
export function cubelet(c, color, x, y, t, i) {
  const b = Math.round(Math.sin(t * 5 + i * 1.7) * 2);
  x = Math.round(x); y = Math.round(y) + b;
  px(c, shade(color, -.35), x - 4, y - 8, 8, 8); px(c, color, x - 4, y - 8, 7, 7); px(c, shade(color, .4), x - 4, y - 8, 7, 1);
  px(c, '#fff', x - 2, y - 6, 2, 2); px(c, '#fff', x + 1, y - 6, 2, 2); px(c, DARK, x - 1, y - 6, 1, 2); px(c, DARK, x + 2, y - 6, 1, 2);
}

// ---------- anime portraits, 56 x 56 ----------
function poly(c, color, pts) {
  c.fillStyle = color;
  const ys = pts.map(p => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y < Math.max(...ys); y++) {
    const xs = [], Y = y + .5;
    pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; if ((p[1] <= Y) !== (q[1] <= Y)) xs.push(p[0] + (Y - p[1]) / (q[1] - p[1]) * (q[0] - p[0])); });
    xs.sort((a, b) => a - b);
    for (let i = 0; i < xs.length; i += 2) { const a = Math.round(xs[i]), b = Math.round(xs[i + 1]); if (b > a) c.fillRect(a, y, b - a, 1); }
  }
}
const MOOD = {
  read: 'calm', edit: 'keen', run: 'keen', web: 'calm', browse: 'calm', film: 'keen', plan: 'calm', think: 'hmm', delegate: 'keen',
  needs: 'wow', done: 'joy', failed: 'ouch', idle: 'sleep', oops: 'ouch',
};
export function portrait(canvas, persona, kind, talking = 0) {
  const c = canvas.getContext('2d'), L = CAST[persona].look, m = MOOD[kind] || 'calm';
  canvas.width = canvas.height = 56;
  const H = L.hair, HI = L.hairHi, HS = shade(H, -.28), SK = L.skin, SS = shade(SK, -.16), T = L.top, line = '#2a1d2c';
  const P = (col, x, y, w, h) => px(c, col, x, y, w, h);
  // hair behind
  if (L.style === 'twintails') { poly(c, HS, [[13, 14], [3, 20], [1, 38], [6, 52], [11, 40], [14, 24]]); poly(c, H, [[12, 14], [4, 20], [3, 36], [7, 46], [10, 34], [13, 24]]); poly(c, HS, [[43, 14], [53, 20], [55, 38], [50, 52], [45, 40], [42, 24]]); poly(c, H, [[44, 14], [52, 20], [53, 36], [49, 46], [46, 34], [43, 24]]); }
  if (L.style === 'long') poly(c, HS, [[13, 12], [43, 12], [48, 34], [50, 56], [6, 56], [8, 34]]);
  if (L.style === 'wavy') { poly(c, HS, [[13, 10], [43, 10], [49, 26], [46, 34], [51, 44], [47, 56], [9, 56], [5, 44], [10, 34], [7, 26]]); poly(c, H, [[11, 16], [16, 30], [11, 40], [15, 54], [9, 50], [7, 43], [11, 34], [8, 26]]); }
  if (L.style === 'bob') poly(c, HS, [[11, 14], [45, 14], [48, 36], [43, 42], [13, 42], [8, 36]]);
  if (L.extra === 'hood') poly(c, shade(T, -.2), [[10, 8], [46, 8], [52, 30], [48, 48], [8, 48], [4, 30]]);
  if (persona === 'chuuni') poly(c, '#3b2560', [[8, 40], [48, 40], [56, 56], [0, 56]]);
  // body
  P(SS, 24, 38, 8, 7);
  poly(c, T, [[22, 43], [34, 43], [46, 47], [50, 56], [6, 56], [10, 47]]);
  poly(c, shade(T, -.2), [[10, 47], [15, 48], [14, 56], [6, 56]]); poly(c, shade(T, -.2), [[46, 47], [41, 48], [42, 56], [50, 56]]);
  if (persona === 'butler') { poly(c, '#f4f4f0', [[22, 43], [34, 43], [30, 56], [26, 56]]); P('#a8323e', 24, 45, 8, 3); P('#7a212c', 27, 45, 2, 3); }
  else if (persona === 'samurai') { poly(c, L.trim, [[22, 43], [25, 43], [31, 56], [27, 56]]); poly(c, L.trim, [[34, 43], [31, 43], [22, 56], [26, 56]]); }
  else if (persona === 'tsun') { poly(c, L.trim, [[19, 43], [37, 43], [40, 49], [28, 47], [16, 49]]); P('#c8322b', 26, 47, 5, 3); P('#c8322b', 25, 50, 2, 4); P('#c8322b', 30, 50, 2, 4); }
  else if (persona === 'robot') { P(L.trim, 23, 48, 10, 5); P('#58e0e8', 25, 49, 3, 3); P('#c8322b', 30, 49, 2, 3); }
  else { poly(c, L.trim, [[21, 43], [35, 43], [28, 50]]); poly(c, SS, [[24, 43], [32, 43], [28, 47]]); }
  if (persona === 'hero') { P('#c8322b', 17, 44, 22, 3); P('#8f1f1c', 17, 46, 22, 1); poly(c, '#c8322b', [[36, 45], [50, 40], [54, 45], [40, 48]]); }
  // face
  if (persona === 'robot') {
    P('#5d6f74', 10, 10, 36, 30); P(SK, 11, 11, 34, 27); P(shade(SK, .35), 12, 11, 30, 2); P('#5d6f74', 7, 20, 3, 9); P('#5d6f74', 46, 20, 3, 9);
    P('#1c2c31', 14, 17, 28, 14); P('#2b4249', 15, 18, 26, 1); P('#6b7c80', 27, 3, 2, 7); P('#ff6a4d', 25, 1, 6, 4); P('#ffb29e', 26, 1, 2, 1);
    const E = L.eye;
    for (const x of [18, 32]) {
      if (m === 'joy') { P(E, x, 24, 1, 2); P(E, x + 1, 22, 1, 2); P(E, x + 2, 21, 2, 2); P(E, x + 4, 22, 1, 2); P(E, x + 5, 24, 1, 2); }
      else if (m === 'sleep') P(E, x, 25, 6, 1);
      else if (m === 'ouch') { for (let i = 0; i < 5; i++) { P(E, x + i, 21 + i, 1, 1); P(E, x + 4 - i, 21 + i, 1, 1); } }
      else if (m === 'wow') { P(E, x - 1, 19, 7, 9); P('#1c2c31', x + 1, 21, 3, 5); }
      else P(E, x, 20, 5, 7);
    }
    if (talking % 2) P('#1c2c31', 22, 33, 12, 4); else for (let i = 0; i < 6; i++) P('#5d6f74', 20 + i * 3, 34, 2, 2);
    return;
  }
  P(SS, 11, 25, 3, 6); P(SS, 42, 25, 3, 6);
  poly(c, line, [[13, 12], [43, 12], [44, 30], [38, 39], [29, 44], [27, 44], [18, 39], [12, 30]]);
  poly(c, SK, [[14, 12], [42, 12], [43, 29], [37, 38], [29, 43], [27, 43], [19, 38], [13, 29]]);
  poly(c, SS, [[14, 12], [42, 12], [42, 20], [28, 18], [14, 21]]);
  // eyes
  const one = (x, flip) => {
    if (m === 'joy') { for (const [i, d] of [[0, 2], [1, 1], [2, 0], [3, 0], [4, 0], [5, 1], [6, 2]]) P(line, x + i, 25 + d, 1, 2); return; }
    if (m === 'sleep') { for (const [i, d] of [[0, 0], [1, 1], [2, 2], [3, 2], [4, 2], [5, 1], [6, 0]]) P(line, x + i, 26 + d, 1, 1); return; }
    if (m === 'ouch') { for (let i = 0; i < 4; i++) { const X = flip ? x + 5 - i : x + 1 + i; P(line, X, 23 + i, 2, 1); P(line, X, 29 - i, 2, 1); } return; }
    const wow = m === 'wow', half = persona === 'sleepy' || persona === 'samurai' || persona === 'butler';
    const top = wow ? 20 : half ? 23 : 21, hgt = 31 - top;
    P('#fff', x, top, 7, hgt); P(line, x - 1, top - 1, 9, 2); P(line, flip ? x + 7 : x - 1, top, 1, 3);
    const ix = x + (m === 'hmm' ? 2 : 1), iy = m === 'hmm' ? top : top + 1, iw = wow ? 4 : 5, ih = hgt - (wow ? 3 : 1);
    P(shade(L.eye, -.35), ix, iy, iw, ih); P(L.eye, ix, iy + Math.ceil(ih / 2), iw, Math.floor(ih / 2)); P(shade(L.eye, .45), ix + 1, iy + ih - 2, iw - 2, 1);
    P(line, ix + 2, iy + 2, iw - 4 || 1, Math.max(2, ih - 5)); P('#fff', ix + (flip ? 0 : 0), iy, 2, 2); P('#fff', ix + iw - 1, iy + ih - 3, 1, 1);
    P(SS, x + 1, 31, 5, 1);
  };
  one(17, false);
  if (L.extra === 'eyepatch') { poly(c, '#15101f', [[31, 20], [41, 20], [41, 28], [36, 32], [31, 28]]); P('#15101f', 14, 19, 28, 1); P(L.trim, 35, 23, 2, 5); P(L.trim, 34, 25, 4, 1); }
  else one(32, true);
  // brows
  const br = { keen: [1, -1], hmm: [0, 0], wow: [-3, -3], ouch: [-1, 1], calm: [-1, -1], joy: [-2, -2], sleep: [0, 0] }[m], angry = persona === 'tsun' || persona === 'hero';
  const slope = m === 'keen' || (angry && m !== 'joy' && m !== 'sleep' && m !== 'ouch') ? 1 : m === 'ouch' || m === 'wow' ? -1 : 0;
  for (let i = 0; i < 6; i++) { const d = Math.round((i - 2.5) * .5 * slope); P(HS, 18 + i, 17 + br[0] + d, 1, 1); if (L.extra !== 'eyepatch') P(HS, 38 - i, 17 + br[0] + d, 1, 1); }
  // blush, nose, mouth
  if (['joy', 'wow'].includes(m) || persona === 'tsun' || persona === 'idol') { P('#ee8f86', 15, 32, 4, 1); P('#ee8f86', 16, 33, 4, 1); P('#ee8f86', 37, 32, 4, 1); P('#ee8f86', 36, 33, 4, 1); }
  P(SS, 28, 32, 1, 2);
  const lip = '#8e3b40';
  if (talking % 2 && m !== 'sleep') { P(lip, 25, 36, 6, 1); P('#5f1f2a', 25, 37, 6, 2); P('#e8857e', 26, 38, 4, 1); P(lip, 26, 39, 4, 1); }
  else if (m === 'joy') { P(lip, 24, 35, 8, 1); P('#5f1f2a', 24, 36, 8, 2); P('#fff', 25, 36, 6, 1); P('#e8857e', 26, 38, 4, 1); }
  else if (m === 'ouch') { [[24, 38], [25, 37], [26, 36], [27, 37], [28, 38], [29, 37], [30, 36], [31, 37]].forEach(([x, y]) => P(lip, x, y, 1, 1)); }
  else if (m === 'wow') { P('#5f1f2a', 26, 36, 4, 3); P(lip, 26, 35, 4, 1); }
  else if (m === 'sleep') P(lip, 27, 37, 3, 1);
  else if (persona === 'gremlin') { P(lip, 23, 36, 10, 1); P('#fff', 24, 37, 2, 2); P('#fff', 30, 37, 2, 1); P(lip, 24, 37, 0, 1); }
  else if (persona === 'tsun' && m !== 'keen') { P(lip, 25, 37, 1, 1); P(lip, 26, 36, 4, 1); P(lip, 30, 37, 1, 1); }
  else { P(lip, 25, 36, 1, 1); P(lip, 26, 37, 4, 1); P(lip, 30, 36, 1, 1); }
  // hair in front
  const fr = pts => { poly(c, H, pts); };
  if (L.style === 'spiky') { fr([[11, 20], [6, 12], [11, 12], [8, 3], [17, 7], [21, 0], [27, 6], [35, 0], [37, 7], [47, 3], [45, 12], [51, 13], [45, 21], [43, 16], [38, 22], [34, 14], [28, 21], [23, 14], [18, 22], [14, 16]]); poly(c, HI, [[18, 9], [24, 6], [22, 12]]); poly(c, HI, [[33, 8], [39, 7], [36, 12]]); }
  if (L.style === 'messy') { fr([[12, 26], [5, 22], [9, 17], [3, 10], [11, 10], [12, 2], [20, 6], [26, 0], [31, 5], [40, 1], [42, 9], [53, 8], [47, 16], [52, 23], [44, 26], [43, 17], [37, 21], [33, 14], [27, 22], [22, 15], [17, 21], [14, 17]]); poly(c, HI, [[14, 9], [22, 7], [18, 12]]); poly(c, HI, [[36, 6], [42, 10], [36, 11]]); }
  if (L.style === 'twintails') { fr([[11, 28], [10, 14], [16, 6], [28, 3], [40, 6], [46, 14], [45, 28], [42, 18], [38, 21], [35, 14], [30, 21], [26, 13], [20, 21], [17, 14], [14, 20]]); poly(c, HI, [[16, 10], [26, 7], [38, 9], [30, 11], [20, 12]]); }
  if (L.style === 'bob') { fr([[11, 34], [9, 16], [16, 7], [28, 4], [40, 7], [47, 16], [45, 34], [42, 20], [14, 21]]); P(H, 14, 14, 28, 6); for (let i = 0; i < 7; i++) P(HS, 17 + i * 4, 17, 1, 4); P(HI, 17, 11, 20, 1); }
  if (L.style === 'swoop') { fr([[11, 30], [9, 15], [16, 5], [30, 2], [42, 6], [47, 16], [46, 32], [43, 24], [40, 27], [37, 17], [28, 20], [18, 15], [14, 22]]); poly(c, HI, [[22, 7], [36, 6], [42, 12], [32, 10]]); }
  if (L.style === 'slick') { fr([[12, 24], [10, 13], [16, 6], [28, 3], [40, 6], [46, 13], [44, 24], [42, 15], [34, 12], [20, 13], [14, 17]]); poly(c, HI, [[16, 9], [28, 6], [40, 9], [28, 8]]); P(HS, 20, 9, 14, 1); }
  if (L.style === 'topknot') { fr([[22, 4], [20, 0], [36, 0], [34, 4]]); P('#a33b35', 23, 4, 10, 2); fr([[12, 24], [10, 13], [17, 6], [39, 6], [46, 13], [44, 24], [42, 14], [36, 12], [31, 16], [28, 12], [18, 13], [14, 16]]); poly(c, HI, [[17, 9], [28, 7], [38, 9], [28, 9]]); }
  if (L.style === 'long') { fr([[11, 36], [8, 18], [15, 8], [41, 8], [48, 18], [45, 36], [43, 18], [28, 15], [13, 19]]); fr([[14, 12], [30, 12], [18, 24], [14, 25]]); fr([[28, 12], [42, 12], [42, 24], [38, 23]]); }
  if (L.style === 'wavy') { fr([[11, 32], [8, 18], [14, 7], [28, 3], [42, 7], [48, 18], [45, 32], [42, 20], [37, 22], [32, 13], [25, 21], [18, 20], [14, 21]]); poly(c, HI, [[16, 10], [27, 6], [39, 9], [28, 9]]); }
  // extras
  if (L.extra === 'headband') { poly(c, '#d8382f', [[11, 14], [28, 11], [45, 14], [45, 18], [28, 15], [11, 18]]); P('#f2efe2', 25, 11, 6, 4); P('#d8382f', 27, 12, 2, 2); }
  if (L.extra === 'bow') for (const x of [7, 41]) { poly(c, '#ffd35c', [[x, 9], [x + 8, 14], [x, 17]]); poly(c, '#e0a52c', [[x + 8, 9], [x, 13], [x + 8, 17]]); P('#fff0b0', x + 3, 12, 2, 2); }
  if (L.extra === 'hood') { poly(c, T, [[7, 22], [6, 8], [10, 0], [18, 5], [38, 5], [46, 0], [50, 8], [49, 22], [45, 13], [28, 8], [11, 13]]); poly(c, L.trim, [[9, 9], [11, 4], [15, 7]]); poly(c, L.trim, [[47, 9], [45, 4], [41, 7]]); }
  if (L.extra === 'goggles') { P('#5a4632', 9, 11, 38, 4); for (const x of [15, 30]) { P('#7a5b3c', x, 7, 12, 11); P('#8fdccf', x + 2, 9, 8, 7); P('#e6fffa', x + 3, 10, 3, 2); } }
  if (L.extra === 'monocle') { P('#e2c04a', 31, 20, 9, 1); P('#e2c04a', 31, 32, 9, 1); P('#e2c04a', 30, 21, 1, 11); P('#e2c04a', 40, 21, 1, 11); for (let i = 0; i < 8; i++) P('#e2c04a', 41 + (i % 2), 32 + i, 1, 1); P('#dfe5ea', 22, 34, 6, 2); P('#dfe5ea', 28, 34, 6, 2); }
  if (L.extra === 'scar') { poly(c, '#b8705a', [[37, 28], [39, 28], [35, 38], [34, 37]]); }
  if (L.extra === 'star') { poly(c, '#ffd84d', [[12, 6], [14, 11], [19, 11], [15, 14], [17, 19], [12, 16], [7, 19], [9, 14], [5, 11], [10, 11]]); P('#fff6c4', 11, 11, 2, 2); }
  if (L.extra === 'hat') { poly(c, '#3f2d5a', [[14, 12], [18, 4], [14, 0], [30, 0], [40, 6], [43, 12]]); poly(c, '#5b437d', [[20, 11], [22, 4], [20, 1], [29, 1], [34, 6], [33, 11]]); poly(c, L.trim, [[14, 9], [43, 9], [43, 13], [14, 13]]); poly(c, '#33264a', [[2, 17], [10, 12], [46, 12], [54, 17], [46, 16], [10, 16]]); P('#ffd84d', 26, 9, 5, 4); P('#3f2d5a', 28, 10, 1, 2); }
  if (m === 'sleep') { P('#bfe3ff', 41, 33, 3, 3); P('#e8f6ff', 41, 33, 1, 1); }
  if (m === 'wow') { poly(c, '#8fd0f0', [[46, 16], [49, 22], [46, 25], [43, 22]]); }
}
