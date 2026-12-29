// The cast in voxels. Same looks as the 2D sprites; they face +z, feet at the origin.
import { CAST } from './cast.js';
import { shade } from './sprites.js';
import { move, turnX, turnY, turnZ, grow } from './voxel.js';

const DARK = '#1b1720';
const memo = new Map();
const dim = (c, k) => { const id = c + k; let v = memo.get(id); if (!v) memo.set(id, v = shade(c, k)); return v; };

// pose: stand walk sit type sleep hold wave cheer think point down
export function person3(b, base, persona, { pose = 'stand', t = 0, mood = 'ok', turn = 0 } = {}) {
  const L = CAST[persona].look, sin = Math.sin(t * 9), sit = ['sit', 'type', 'sleep', 'think'].includes(pose);
  let m = grow(base, 1.12);
  if (pose === 'down') { m = move(m, 0, 3, 0); m = turnX(m, -Math.PI / 2); m = move(m, 0, -9, 0); }
  if (sit) m = move(m, 0, 2.4, 0);
  if (pose === 'cheer') m = move(m, 0, Math.abs(Math.sin(t * 6)) * 3, 0);
  if (pose === 'wave') m = move(m, 0, Math.max(0, Math.sin(t * 7)) * 1.6, 0);
  // legs swing from the hip
  for (const s of [-1, 1]) {
    const leg = turnX(move(m, s * 2.1, 4.5, 0), sit ? -1.45 : pose === 'walk' ? sin * s * .75 : 0);
    b.box(leg, 0, -1.9, 0, 3.3, 3.8, 3.4, L.leg); b.box(leg, 0, -4, .5, 3.5, 1.1, 4.4, DARK);
  }
  // body, leaning into the work
  const lean = pose === 'sleep' ? .5 : pose === 'type' ? .14 : pose === 'walk' ? .08 : 0;
  let B = turnX(move(m, 0, 4.3, 0), lean);
  const breath = Math.sin(t * 2) * .12;
  b.box(B, 0, 3.6, 0, 8, 7.2, 5, L.top); b.box(B, 0, .3, 0, 8.2, .9, 5.2, dim(L.top, -.25));
  if (persona === 'chuuni') { const cape = turnX(move(B, 0, 7, -2.7), .12 + (pose === 'walk' ? .35 + sin * .1 : .05 + Math.sin(t * 1.6) * .04)); b.box(cape, 0, -5, 0, 9.4, 10, .8, '#3b2560'); b.box(cape, 0, -5, .5, 8.4, 9.6, .3, L.trim); }
  if (persona === 'butler') { b.box(B, 0, 4.6, 2.55, 3, 5, .3, '#f4f4f0'); b.box(B, 0, 6.6, 2.9, 3, 1.1, .5, '#a8323e'); }
  else if (persona === 'samurai') { b.box(turnZ(move(B, -1, 4.6, 2.6), .5), 0, 0, 0, 1.4, 6, .3, L.trim); b.box(turnZ(move(B, 1, 4.6, 2.65), -.5), 0, 0, 0, 1.4, 6, .3, L.trim); b.box(B, 0, 1.4, 0, 8.3, 1.4, 5.3, '#a33b35'); b.box(turnZ(move(B, 4.6, 1.6, -1), .5), 0, 0, 0, 1, 1.4, 11, '#22262e'); }
  else if (persona === 'robot') { b.box(B, 0, 4.4, 2.6, 5, 3, .4, L.trim); b.box(B, -1.1, 4.5, 2.9, 1.2, 1.4, .3, '#58e0e8', { glow: 1 }); b.box(B, 1.2, 4.5, 2.9, 1.2, 1.4, .3, '#c8322b', { glow: .6 }); }
  else if (persona === 'tsun') { b.box(B, 0, 6.6, .3, 8.3, 1.4, 5.2, L.trim); b.box(B, 0, 5.4, 2.8, 2.6, 1.4, .6, '#c8322b'); b.box(B, 0, -.6, 0, 9, 1.6, 6, dim(L.top, -.1)); }
  else if (persona === 'hero') { b.box(B, 0, 7, .2, 8.4, 1.4, 5.8, '#c8322b'); const tail = turnX(move(B, 2.4, 7, -3), .9 + Math.sin(t * (pose === 'walk' ? 9 : 2.4)) * .25); b.box(tail, 0, -3, 0, 2, 6, .7, '#c8322b'); }
  else b.box(B, 0, 6.4, 2.55, 3, 1.6, .3, L.trim);
  // arms swing from the shoulder: [forward, outward]
  const arm = (s, fwd, out, long = 5.2) => { const a = turnZ(turnX(move(B, s * 5.1, 6.6, 0), -fwd), s * out); b.box(a, 0, -long / 2 + .5, 0, 2.3, long, 2.8, dim(L.top, -.12)); b.box(a, 0, -long + .1, 0, 2.2, 1.7, 2.6, L.skin); return a; };
  if (pose === 'walk') { arm(-1, sin * .8, .08); arm(1, -sin * .8, .08); }
  else if (pose === 'type') { arm(-1, 1.35 + Math.sin(t * 17) * .16, -.12); arm(1, 1.35 + Math.sin(t * 17 + 2) * .16, -.12); }
  else if (pose === 'sleep') { arm(-1, 1.7, -.2); arm(1, 1.7, -.2); }
  else if (pose === 'hold') { arm(-1, 1.15, -.3); arm(1, 1.15, -.3); const p = turnX(move(B, 0, 4.6, 5.4), -.5); b.box(p, 0, 0, 0, 6.5, 5, .7, '#a8503c'); b.box(p, 0, .1, -.4, 5.8, 4.5, .5, '#f6eed8'); }
  else if (pose === 'wave') { arm(-1, .1, .15); arm(1, .1, 2.6 + Math.sin(t * 12) * .35); }
  else if (pose === 'cheer') { arm(-1, 0, 2.7 + Math.sin(t * 8) * .2); arm(1, 0, 2.7 - Math.sin(t * 8) * .2); }
  else if (pose === 'think') { arm(-1, .7, -.25); arm(1, 2.15, -.45); }
  else if (pose === 'point') { arm(-1, .05, .1); arm(1, 1.5 + Math.sin(t * 3) * .14, .1); }
  else if (pose === 'down') { arm(-1, 0, 1.3); arm(1, 0, 1.1); }
  else { arm(-1, breath * .4, .1); arm(1, -breath * .4, .1); }
  // head
  let H = move(B, 0, 7.3 + breath, .2);
  H = turnX(turnY(H, pose === 'sleep' ? -.75 : turn), pose === 'sleep' ? .1 : pose === 'think' ? -.12 + Math.sin(t * 1.4) * .05 : pose === 'hold' ? .22 : -lean);
  if (pose === 'sleep') H = turnZ(H, -.42); else if (pose === 'cheer') H = turnZ(H, Math.sin(t * 6) * .1);
  head(b, H, persona, L, t, pose === 'sleep' ? 'sleep' : mood);
}

function head(b, m, persona, L, t, mood) {
  const H = L.hair, S = dim(L.hair, -.22), I = L.hairHi, Z = 4.75;
  const P = (c, x, y, z, w, h, d, o) => b.box(m, x, y, z, w, h, d, c, o);
  P(L.skin, 0, 4.7, 0, 10.4, 9.4, 9.2);
  const shut = mood === 'sleep' || Math.floor(t * 2.2) % 13 === 0;
  if (persona === 'robot') {
    P(dim(L.skin, .25), 0, 9.6, 0, 10, .6, 8.8); P('#1c2c31', 0, 4.9, Z, 8.6, 4.6, .4);
    for (const s of [-1, 1]) { mood === 'hurt' ? cross3(b, m, s * 2.2, 4.9, Z + .3, L.eye, .4) : P(L.eye, s * 2.2, 5, Z + .3, 1.9, shut ? .6 : mood === 'happy' ? 1.1 : 2.8, .3, { glow: 1 }); P('#5d6f74', s * 5.7, 4.8, 0, 1.4, 3.4, 3.4); }
    for (let i = -2; i < 3; i++) P('#5d6f74', i * 1.3, 1.3, Z - .05, .7, .8, .3);
    P('#6b7c80', 0, 11, 0, .9, 2.6, .9); P('#ff6a4d', 0, 12.8, 0, 2.2, 1.8, 2.2, { glow: .5 + .5 * Math.sin(t * 4) ** 2 });
    return;
  }
  // big anime eyes
  for (const s of [-1, 1]) {
    const x = s * 2.45;
    if (s > 0 && L.extra === 'eyepatch') { P('#15101f', x, 4.6, Z, 3.6, 3.6, .7); P(L.trim, x, 4.6, Z + .4, .7, 2, .2, { glow: .7 }); P('#15101f', 0, 6.2, 0, 10.7, .7, 9.5); continue; }
    if (mood === 'hurt') { cross3(b, m, x, 4.4, Z, DARK, 0); continue; }
    if (mood === 'happy') { P(DARK, x, 5, Z, 1.4, .7, .3); P(DARK, x - 1.1, 4.5, Z, .8, .9, .3); P(DARK, x + 1.1, 4.5, Z, .8, .9, .3); continue; }
    if (shut) { P(DARK, x, 4, Z, 2.8, .6, .3); continue; }
    P('#ffffff', x, 4.4, Z - .15, 3.1, 3.7, .4); P(dim(L.eye, -.35), x - s * .15, 4.8, Z + .03, 2.1, 2.7, .3); P(L.eye, x - s * .15, 3.6, Z + .06, 2.1, 1.3, .3);
    P(DARK, x, 6.3, Z + .08, 3.7, .75, .4); P('#ffffff', x - .55, 5.3, Z + .15, .85, .95, .3);
  }
  P('#ee8f86', -3.7, 2.2, Z - .08, 1.6, .7, .3); P('#ee8f86', 3.7, 2.2, Z - .08, 1.6, .7, .3);
  if (mood === 'happy' || mood === 'wow') { P('#7a2630', 0, 1.7, Z, 2.2, 1.5, .3); P('#e8857e', 0, 1.25, Z + .05, 1.5, .5, .3); } else P('#8e3b40', 0, 1.6, Z, mood === 'hurt' ? 2.4 : 1.6, .5, .3);
  // hair: a cap, then each style on top
  P(H, 0, 10, -.2, 11.4, 2.4, 10.4); P(H, 0, 6, -4.7, 11.4, 9, 1.8); P(H, -5.4, 7.2, -.9, 1.2, 5, 8.2); P(H, 5.4, 7.2, -.9, 1.2, 5, 8.2);
  P(I, -1, 11.3, 1.2, 6, .4, 4);
  const spike = (x, y, z, s, rx, rz, c = H) => b.box(turnZ(turnX(move(m, x, y, z), rx), rz), 0, s / 2, 0, s * .8, s * 1.5, s * .8, c);
  const fringe = (...hs) => hs.forEach((h, i) => { const w = 11 / hs.length; P(i % 2 ? H : dim(H, .06), -5.5 + w * (i + .5), 9.6 - h / 2, Z + .25, w, h, 1.1); });
  if (L.style === 'spiky') { fringe(3.4, 1.6, 3, 1.6, 3.4); for (const [x, z, rx, rz] of [[-4, 2, .3, .5], [0, 2.4, .5, .1], [4, 2, .3, -.5], [-3, -2, -.4, .5], [2, -2, -.5, -.3], [-5, -3, -.7, .9], [5, -3, -.7, -.9]]) spike(x, 10.4, z, 3.2, rx, rz); }
  if (L.style === 'messy') { fringe(2, 3.8, 1.6, 3.4, 2.4); for (const [x, y, z, rx, rz] of [[-5, 8, 1, 0, 1.4], [5, 8, 1, 0, -1.4], [-5, 5, -2, -.5, 1.7], [5, 5, -2, -.5, -1.7], [-3, 10.5, 0, .2, .6], [3, 10.5, -1, -.3, -.5], [0, 10.5, -3, -.9, 0], [0, 7, -5, -1.8, .2]]) spike(x, y, z, 3.4, rx, rz); }
  if (L.style === 'twintails') { fringe(4.2, 2.4, 3.2, 2.4, 4.2); for (const s of [-1, 1]) { const w = turnZ(turnX(move(m, s * 6.3, 8.6, -1.6), Math.sin(t * 2.6 + s) * .1), s * .2); b.box(w, 0, -4.5, 0, 3.2, 10, 3.4, H); b.box(w, s * .3, -10.4, 0, 2.2, 3, 2.4, S); } }
  if (L.style === 'bob') { fringe(3.4, 3.4, 3.4, 3.4, 3.4); P(S, -5.6, 4.6, 0, 1.4, 6, 8); P(S, 5.6, 4.6, 0, 1.4, 6, 8); }
  if (L.style === 'swoop') { fringe(2, 2.4, 3.2, 4.4, 5.6); P(I, 1.6, 10.2, Z + .4, 5, .6, .9); spike(-5, 9.5, -3, 2.8, -.5, .8); }
  if (L.style === 'slick') { P(H, 0, 9.6, Z - .3, 10.8, 1.3, 1.2); P(I, 0, 11.3, 0, 9, .4, 9); P(I, 0, 11.35, -2, 3, .5, 6); }
  if (L.style === 'topknot') { P(H, 0, 9.4, Z - .2, 10.8, 1.6, 1.2); P('#a33b35', 0, 11.7, -2.4, 2.8, 1, 2.8); P(H, 0, 13.4, -2.6, 3.4, 2.8, 3.4); }
  if (L.style === 'long') { fringe(4, 2.2, 1.8, 2.2, 4); P(S, 0, 1, -5, 11.6, 13, 2); P(H, -5.8, 2, -2, 1.6, 10, 4); P(H, 5.8, 2, -2, 1.6, 10, 4); }
  if (L.style === 'wavy') { fringe(4.4, 2.8, 1.8, 3.2, 4); const s = Math.sin(t * 2) * .05, w = turnX(move(m, 0, 6, -5), s); b.box(w, 0, -3, 0, 12, 7, 2.6, H); b.box(w, 1, -8, -.3, 12, 5, 2.8, S); b.box(w, -1, -11.4, 0, 9, 3, 2.4, H); }
  // extras
  if (L.extra === 'headband') { P('#d8382f', 0, 8.4, 0, 11.9, 1.5, 10.8); P('#f2efe2', 0, 8.4, 5.4, 3, 1.5, .5); for (const s of [-1, 1]) b.box(turnX(turnZ(move(m, s * 1.2, 8.2, -5.6), s * .25), .7 + Math.sin(t * 3 + s) * .2), 0, -2.6, 0, 1.3, 5.2, .4, '#d8382f'); }
  if (L.extra === 'bow') for (const s of [-1, 1]) { P('#ffd35c', s * 6.2, 10, -1.2, 2.2, 2.6, 3.6); P('#e0a52c', s * 6.6, 10, -1.2, 2.2, 1.2, 1.2); }
  if (L.extra === 'hood') { const T = L.top; P(T, 0, 11.2, -1, 12.8, 1.8, 11); P(T, 0, 6, -6, 12.8, 11, 1.4); P(T, -6.4, 6.4, -1.6, 1.2, 9.6, 8.6); P(T, 6.4, 6.4, -1.6, 1.2, 9.6, 8.6); for (const s of [-1, 1]) { P(T, s * 4.2, 13.4, 0, 3.4, 3.2, 2.2); P(L.trim, s * 4.2, 13.2, 1.15, 1.6, 1.8, .3); } }
  if (L.extra === 'goggles') { P('#5a4632', 0, 9, 0, 12, 1.4, 11); for (const s of [-1, 1]) { P('#7a5b3c', s * 2.5, 9.4, 5.7, 4.2, 3.6, 1.4); P('#8fdccf', s * 2.5, 9.4, 6.4, 3, 2.4, .4, { glow: .35 }); } }
  if (L.extra === 'monocle') { const g = '#e2c04a'; P(g, 2.45, 6.8, Z + .4, 4, .5, .4); P(g, 2.45, 2.3, Z + .4, 4, .5, .4); P(g, .5, 4.5, Z + .4, .5, 4.6, .4); P(g, 4.4, 4.5, Z + .4, .5, 4.6, .4); P('#e8edf0', -1.2, 2.3, Z + .1, 2.4, .8, .5); P('#e8edf0', 1.2, 2.3, Z + .1, 2.4, .8, .5); }
  if (L.extra === 'scar') b.box(turnZ(move(m, 3.6, 3.4, Z), .3), 0, 0, 0, .6, 4, .2, '#b8705a');
  if (L.extra === 'star') { const s = turnZ(move(m, -4.2, 9.6, 5.6), Math.sin(t * 2) * .15); b.box(s, 0, 0, 0, 3, 3, .8, '#ffd84d', { glow: .4 }); b.box(turnZ(s, .785), 0, 0, 0, 2.7, 2.7, 1, '#ffe98a', { glow: .4 }); }
  if (L.extra === 'hat') { P('#33264a', 0, 10.9, 0, 18, 1.1, 16); P('#4a3566', 0, 12.9, 0, 11, 3.2, 10.6); P(L.trim, 0, 12, 0, 11.4, 1.3, 11); P('#ffd84d', 0, 12, 5.6, 2.4, 1.8, .4); P('#4a3566', -.6, 15.6, -.6, 7.4, 2.8, 7); P('#4a3566', -1.8, 18, -1.6, 4.4, 2.6, 4); P('#4a3566', -3.8, 19.4, -2.2, 3, 1.8, 2.4); }
}
function cross3(b, m, x, y, z, c, glow) { for (const a of [.785, -.785]) b.box(turnZ(move(m, x, y, z), a), 0, 0, 0, 3.4, .7, .4, c, { glow }); }

export function cubelet3(b, m, color, t) {
  b.box(m, 0, 0, 0, 6.4, 6.4, 6.4, color, { glow: .2 }); b.box(m, 0, 3.4, 0, 4, .6, 4, dim(color, .35));
  for (const s of [-1, 1]) { b.box(m, s * 1.5, .5, 3.25, 1.7, Math.floor(t * 2) % 9 ? 2.2 : .5, .3, '#ffffff', { glow: .5 }); b.box(m, s * 1.5 + .2, .4, 3.4, .8, Math.floor(t * 2) % 9 ? 1.5 : .3, .3, DARK); }
}
