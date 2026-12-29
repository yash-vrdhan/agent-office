import { CAST, speak } from './cast.js';
import { portrait } from './sprites.js';
import { World } from './world.js';
import { World3D } from './world3d.js';
import { demo } from './demo.js';

const $ = id => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let world, flat = false;
try { flat = localStorage.getItem('view') === '2d'; } catch { /* private window */ }
// A canvas keeps the first kind of drawing it is given, so each view gets a fresh one.
function setView(two) {
  world?.destroy();
  const fresh = () => { const c = document.createElement('canvas'); c.id = 'world'; c.setAttribute('aria-hidden', 'true'); $('world').replaceWith(c); return c; };
  try { world = two ? new World(fresh(), still) : new World3D(fresh(), still); flat = two; }
  catch (e) { console.warn('3D is not available here, using 2D:', e.message); world = new World(fresh(), still); flat = true; }
  $('stage').classList.toggle('deep', !flat); $('view').textContent = flat ? '3D view' : '2D view'; $('hint').hidden = flat;
}
$('view').onclick = () => { setView(!flat); try { localStorage.setItem('view', flat ? '2d' : '3d'); } catch { /* fine */ } arrange(); };
const isDemo = new URLSearchParams(location.search).has('demo');
const FACT = {
  read: 'Reading', edit: 'Editing', run: 'Running', web: 'Looking up', browse: 'Using a browser or app', film: 'Video editing', plan: 'Getting organised',
  think: 'Thinking', delegate: 'Handing off', needs: 'Needs you', done: 'Finished since you last looked', failed: 'Stopped with an error', idle: 'Resting',
};
const URGENT = { needs: 3, failed: 2 };
let agents = [], offDuty = [], featured = null, hovered = null, featuredAt = 0, connected = true;
const cards = new Map(); // id -> { el, bubble, sig, until }

function ago(ms) {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  return s < 60 ? `${Math.floor(s)}s` : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`;
}
const sig = a => a.kind + a.detail + (a.oops ? '!' : '');

// ---------- live data ----------
function apply(data) {
  agents = data.agents; offDuty = data.offDuty;
  const now = performance.now(), ids = new Set(agents.map(a => a.id));
  for (const [id, k] of cards) if (!ids.has(id)) { k.el.remove(); cards.delete(id); }
  let news = null;
  for (const a of agents) {
    let k = cards.get(a.id);
    if (!k) {
      const el = document.createElement('button'), bubble = document.createElement('span'), tag = document.createElement('span');
      bubble.className = 'bubble'; tag.className = 'tag'; tag.textContent = a.name; el.append(bubble, tag);
      el.onclick = () => open(a.id);
      el.onpointerenter = el.onfocus = () => { hovered = a.id; feature(a.id); };
      el.onpointerleave = el.onblur = () => { if (hovered === a.id) hovered = null; };
      $('people').append(el); cards.set(a.id, k = { el, bubble, until: 0 });
    }
    const s = sig(a);
    if (k.sig !== s) {
      k.sig = s; k.bubble.textContent = speak(a);
      if (a.kind !== 'idle') { k.until = now + 6500; news = !news || (URGENT[a.kind] || 0) >= (URGENT[news.kind] || 0) ? a : news; }
      k.el.className = 'agent ' + a.kind;
      k.el.setAttribute('aria-label', `${a.name}, ${a.project}: ${a.title}. ${FACT[a.kind]}${a.detail ? ': ' + a.detail : ''}. Open chat.`);
    }
  }
  const n = k => agents.filter(a => k.includes(a.kind)).length, needs = agents.filter(a => a.kind === 'needs');
  const rest = n(['idle']), done = n(['done']), bad = n(['failed']);
  $('tally').textContent = [`${agents.length - rest - done - bad - needs.length} working`, done && `${done} finished`, bad && `${bad} failed`, `${rest} resting`].filter(Boolean).join('  ·  ');
  $('call').hidden = !needs.length;
  $('call').textContent = needs.length === 1 ? `! ${needs[0].name} needs you` : `! ${needs.length} need you`;
  $('call').onclick = () => open(needs[0].id);
  document.title = (needs.length ? `(${needs.length}) ` : '') + 'Agent Office';
  $('empty').hidden = agents.length > 0;
  $('empty').textContent = 'The office is empty. Start a Claude Code session and someone will clock in.';
  $('rosterBtn').textContent = `Off duty (${offDuty.length})`;
  drawRoster(); arrange();
  const cur = agents.find(a => a.id === featured);
  if (!cur) feature((needs[0] || news || agents[0])?.id);
  else if (!hovered && news && news.id !== featured && ((URGENT[news.kind] || 0) > (URGENT[cur.kind] || 0) || (!URGENT[cur.kind] || now - featuredAt > 9000) && now - featuredAt > 3500)) feature(news.id);
  else feature(featured);
}
function arrange() {
  if (!agents) return;
  const r = $('stage').getBoundingClientRect();
  world.layout(agents, Math.floor(r.width), Math.floor(r.height)); world.update(agents);
}

let rosterKey = '';
function drawRoster() {
  const key = JSON.stringify(offDuty); if (key === rosterKey) return; rosterKey = key;
  $('rosterList').replaceChildren(...offDuty.map(s => {
    const li = document.createElement('li'), b = document.createElement('button'), sm = document.createElement('small');
    b.textContent = s.title; sm.textContent = `${s.project} · ${ago(s.at)} ago${s.needs ? ' · has a question for you' : ''}`; b.append(sm); b.onclick = () => open(s.id); li.append(b); return li;
  }));
}

// ---------- dialogue box ----------
let typed = { key: '', full: '', n: 0 };
function feature(id) {
  const a = agents.find(x => x.id === id); $('talk').hidden = !a; if (!a) return;
  if (featured !== id) { featured = id; featuredAt = performance.now(); }
  world.focus = id;
  for (const [k, v] of cards) v.el.classList.toggle('on', k === id);
  const C = CAST[a.persona], key = id + sig(a);
  if (typed.key !== key) {
    typed = { key, full: speak(a), n: still ? 999 : 0 };
    $('talk').classList.toggle('urgent', a.kind === 'needs' || a.kind === 'failed');
    $('who').replaceChildren(a.name, Object.assign(document.createElement('small'), { textContent: C.role }));
    $('talk').style.setProperty('--accent', C.accent);
    $('open').textContent = a.app ? 'Open chat' : 'Get resume command'; $('open').onclick = () => open(a.id);
    $('line').textContent = still ? typed.full : '';
    portrait($('face'), a.persona, a.oops ? 'oops' : a.kind);
  }
  const b = Object.assign(document.createElement('b'), { textContent: a.title });
  $('fact').replaceChildren(b, ` in ${a.project}`, document.createElement('br'), `${FACT[a.kind]} · ${ago(a.since)}${a.detail ? ' · ' + a.detail : ''}`);
  $('steps').replaceChildren(...[...a.helpers.map(h => `Helper: ${h.job}`), ...a.steps.map(s => `${FACT[s.kind]}: ${s.detail}`).reverse()].slice(0, 4).map(x => Object.assign(document.createElement('li'), { textContent: x, title: x })));
}
function type(dt) {
  if (typed.n >= typed.full.length) return;
  typed.n = Math.min(typed.full.length, typed.n + dt * 42);
  $('line').textContent = typed.full.slice(0, Math.floor(typed.n));
  const a = agents.find(x => x.id === featured);
  if (a) portrait($('face'), a.persona, a.oops ? 'oops' : a.kind, typed.n >= typed.full.length ? 0 : Math.floor(typed.n / 4));
}

// ---------- opening a chat ----------
let toastTimer;
function toast(msg, code) {
  $('toast').replaceChildren(msg, ...(code ? [Object.assign(document.createElement('code'), { textContent: code })] : [])); $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').hidden = true, code ? 12000 : 2600);
}
async function open(id) {
  const s = [...agents, ...offDuty].find(x => x.id === id);
  if (isDemo) return toast(`Demo: this would open “${s?.title}”.`);
  try {
    const res = await fetch('/open/' + encodeURIComponent(id), { method: 'POST' }), out = await res.json();
    if (!res.ok) return toast(out.error + '. Try the Off duty list or the Claude sidebar.');
    if (out.opened) { $('roster').hidePopover?.(); return toast(`Opening “${s?.title}” in Claude…`); }
    if (!out.command) return toast('This session has no chat to open yet.');
    const cmd = out.command;
    let copied = true; try { await navigator.clipboard.writeText(cmd); } catch { copied = false; }
    toast(copied ? 'This one runs in a terminal. Resume command copied:' : 'This one runs in a terminal. Resume it with:', cmd);
  } catch { toast('The office server isn’t running. Start it again from your terminal.'); }
}

// ---------- steering the 3D camera ----------
const stage = $('stage'), held = new Map(); let pinch = 0;
stage.addEventListener('pointerdown', e => { if (flat || e.target.closest('.agent')) return; held.set(e.pointerId, [e.clientX, e.clientY]); stage.setPointerCapture(e.pointerId); stage.classList.add('steering'); });
stage.addEventListener('pointermove', e => {
  const p = held.get(e.pointerId); if (!p) return;
  if (held.size === 1) world.orbit?.(e.clientX - p[0], e.clientY - p[1]);
  held.set(e.pointerId, [e.clientX, e.clientY]);
  if (held.size === 2) { const [a, b] = [...held.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) world.dolly?.(pinch / d); pinch = d; }
  $('hint').hidden = true;
});
for (const type of ['pointerup', 'pointercancel']) stage.addEventListener(type, e => { held.delete(e.pointerId); pinch = 0; if (!held.size) stage.classList.remove('steering'); });
stage.addEventListener('wheel', e => { if (flat) return; e.preventDefault(); world.dolly(Math.exp(clampStep(e.deltaY) * .0022)); $('hint').hidden = true; }, { passive: false });
stage.addEventListener('dblclick', e => { if (!flat && !e.target.closest('.agent')) world.home(); });
const clampStep = v => Math.max(-120, Math.min(120, v));
addEventListener('keydown', e => {
  if (flat || e.metaKey || e.ctrlKey || e.altKey) return;
  const go = { ArrowLeft: [-40, 0], ArrowRight: [40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
  if (go) world.orbit(...go); else if (e.key === '+' || e.key === '=') world.dolly(.85); else if (e.key === '-') world.dolly(1.18); else if (e.key === '0') world.home(); else return;
  e.preventDefault();
});
$('home').onclick = () => world.home?.();

// ---------- animation ----------
let prev = 0, acc = 0;
function loop(ms) {
  requestAnimationFrame(loop);
  const dt = Math.min(.2, (ms - prev) / 1000); acc += dt; prev = ms;
  // 24 fps suits pixel art and keeps the fan quiet; 3D gets 30, or full speed while you steer.
  if (acc < (flat ? 1 / 24 : world.gliding ? 0 : 1 / 31)) return;
  world.frame(ms / 1000, acc); type(acc); acc = 0; place(ms); $('home').hidden = !world.moved;
}
function place(now) {
  const shown = [], stage = $('stage'), W = stage.clientWidth;
  for (const [id, k] of cards) {
    const m = world.actors.get(id); if (!m) continue;
    const p = world.screen(m), S = k.s = p.s, w = 24 * S, h = (flat ? 30 : 36) * S;
    k.el.style.width = w + 'px'; k.el.style.height = h + 'px';
    k.x = p.x; k.el.style.transform = `translate(${Math.round(k.x - w / 2)}px, ${Math.round(p.top - 3 * S)}px)`;
    const show = m.a.kind === 'needs' || hovered === id || now < k.until;
    if (k.bubble.hidden === show) k.bubble.hidden = !show;
    k.m = m; if (show) { k.y = p.top; shown.push(k); }
  }
  // keep bubbles on screen and stacked instead of overlapping
  const rank = k => (hovered && world.actors.get(hovered) === k.m ? 0 : k.m.a.kind === 'needs' ? 1 : 2);
  shown.sort((a, b) => rank(a) - rank(b) || b.until - a.until);
  const placed = [];
  for (const k of shown) {
    const bw = k.bubble.offsetWidth, bh = k.bubble.offsetHeight, nudge = Math.max(8 - (k.x - bw / 2), 0) - Math.max(k.x + bw / 2 - W + 8, 0);
    let lift = 0; const L = k.x + nudge - bw / 2;
    for (const p of placed) if (Math.abs(p.y - k.y) < 60 && L < p.R + 8 && L + bw > p.L - 8) lift = Math.max(lift, p.lift + p.h + 10);
    // No headroom left under this ceiling: the newest and most urgent keep their bubble.
    if (lift && (lift + bh + 8 > (m => m.top - m.r.y)(k.m) * k.s + 12)) { k.bubble.style.visibility = 'hidden'; continue; }
    k.bubble.style.visibility = '';
    placed.push({ L, R: L + bw, y: k.y, lift, h: bh });
    k.bubble.style.setProperty('--lift', lift + 'px'); k.bubble.style.setProperty('--nudge', nudge + 'px');
  }
}
setView(flat);
requestAnimationFrame(loop);
addEventListener('resize', arrange);
setInterval(() => { if (featured && connected) feature(featured); }, 1000);

if (isDemo) demo(apply);
else {
  const es = new EventSource('/events');
  es.onmessage = e => { connected = true; $('stage').style.filter = ''; if (e.data) apply(JSON.parse(e.data)); };
  es.onerror = () => { if (connected) { connected = false; $('stage').style.filter = 'grayscale(.8)'; } $('tally').textContent = 'Lost touch with the office. Reconnecting…'; };
}
