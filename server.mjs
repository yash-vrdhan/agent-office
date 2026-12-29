#!/usr/bin/env node
// Agent Office. No dependencies, read-only, 127.0.0.1 only.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Office } from './lib/office.mjs';
import { Casting } from './lib/casting.mjs';
import { locations, openLink, resumeCommand } from './lib/platform.mjs';

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log('agent-office              open the office in your browser\nagent-office --no-open    start it without opening a browser\n\nSettings: PORT, CLAUDE_CONFIG_DIR, AGENT_OFFICE_HOME');
  process.exit(0);
}
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const FIRST_PORT = Number(process.env.PORT) || 4517;
let port = FIRST_PORT;
const hosts = () => [`127.0.0.1:${port}`, `localhost:${port}`];
const wantsBrowser = !process.argv.includes('--no-open');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };
const HEAD = {
  'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
};

const at = locations();
const office = new Office(at);
const casting = new Casting(path.join(at.own, 'cast.json'));
const clients = new Set();
let latest = '';

function tick() {
  let snap;
  try { snap = office.snapshot(); } catch (e) { console.error('snapshot failed:', e.message); return; }
  casting.assign(snap.agents);
  const body = JSON.stringify(snap);
  if (body === latest) return;
  latest = body;
  for (const res of clients) res.write(`data: ${body}\n\n`);
}

const send = (res, code, type, body) => { res.writeHead(code, { ...HEAD, 'Content-Type': `${type}; charset=utf-8` }); res.end(body); };
const reply = (res, code, obj) => send(res, code, 'application/json', JSON.stringify(obj));

const server = http.createServer((req, res) => {
  // A stray website must not be able to read this through DNS rebinding.
  if (!hosts().includes(req.headers.host)) return send(res, 403, 'text/plain', 'Local use only');
  const { pathname } = new URL(req.url, 'http://x');
  if (pathname === '/hello') return send(res, 200, 'text/plain', 'agent-office');

  if (req.method === 'POST' && pathname.startsWith('/open/')) {
    if (!hosts().some(h => req.headers.origin === 'http://' + h)) return reply(res, 403, { error: 'Wrong origin' });
    const t = office.targets.get(decodeURIComponent(pathname.slice(6)));
    if (!t) return reply(res, 404, { error: 'That session is gone' });
    if (!t.link) return reply(res, 200, { opened: false, command: t.resume && resumeCommand(t.cwd, t.resume) });
    // The link is built by us from a validated id, and passed without a shell.
    return openLink(t.link).then(() => reply(res, 200, { opened: true }), () => reply(res, 500, { error: 'The Claude app could not be opened' }));
  }
  if (req.method !== 'GET') return send(res, 405, 'text/plain', 'Not allowed');
  if (pathname === '/events') {
    res.writeHead(200, { ...HEAD, 'Content-Type': 'text/event-stream', Connection: 'keep-alive' });
    res.write(`retry: 1500\ndata: ${latest}\n\n`);
    clients.add(res); req.on('close', () => clients.delete(res));
    return;
  }
  const file = path.join(PUBLIC, path.normalize(pathname === '/' ? '/index.html' : pathname));
  if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, 'text/plain', 'No');
  fs.readFile(file, (err, data) => err ? send(res, 404, 'text/plain', 'Not found')
    : send(res, 200, TYPES[path.extname(file)] || 'application/octet-stream', data));
});

const url = p => `http://127.0.0.1:${p}`;
const showPage = p => { if (wantsBrowser) openLink(url(p)).catch(() => console.log(`Open ${url(p)} in your browser.`)); };
// If the office is already running, just show it. If something else has the port, move along.
const isOffice = p => fetch(url(p) + '/hello', { signal: AbortSignal.timeout(1500) }).then(r => r.text()).then(t => t === 'agent-office').catch(() => false);
server.on('error', async e => {
  if (e.code !== 'EADDRINUSE') { console.error(e.message); process.exit(1); }
  if (await isOffice(port)) { console.log(`The office is already open: ${url(port)}`); showPage(port); return; }
  if (process.env.PORT || port >= FIRST_PORT + 10) { console.error(`Port ${port} is busy. Pick another with the PORT setting.`); process.exit(1); }
  server.listen(++port, '127.0.0.1');
});
server.once('listening', () => {
  tick(); setInterval(tick, 700);
  setInterval(() => { for (const r of clients) r.write(': hi\n\n'); }, 20000);
  console.log(`Agent Office is open: ${url(port)}\nLeave this window running. Press Ctrl+C to close the office.`);
  showPage(port);
});
server.listen(port, '127.0.0.1');
