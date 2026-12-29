import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Office } from '../lib/office.mjs';
import { Casting } from '../lib/casting.mjs';
import { classify } from '../lib/activity.mjs';
import { locations, opener, openLink, resumeCommand } from '../lib/platform.mjs';
import { CAST, speak } from '../public/cast.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CLI = '11111111-2222-4333-8444-555555555555', APP = 'local_aaaaaaaa-2222-4333-8444-555555555555';

// A made-up home folder shaped like a real one.
function home(t, { app = true, status = 'busy', desk = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'office-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const at = { registry: path.join(dir, 'claude/sessions'), projects: path.join(dir, 'claude/projects'), desktop: [path.join(dir, 'app')], own: path.join(dir, 'own') };
  const cwd = path.join(dir, "it's a project"), log = path.join(at.projects, 'p', CLI + '.jsonl'), now = Date.now();
  for (const d of [at.registry, path.dirname(log), path.join(at.desktop[0], 'a/b')]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(at.registry, process.pid + '.json'), JSON.stringify({ pid: process.pid, sessionId: CLI, cwd, startedAt: now, statusUpdatedAt: now, name: 'Test session', status, ...(app && { hostSessionId: APP }) }));
  if (app) fs.writeFileSync(path.join(at.desktop[0], 'a/b', APP + '.json'), JSON.stringify({ sessionId: APP, cliSessionId: CLI, cwd, title: 'Desk title', lastActivityAt: 5, lastFocusedAt: 9, remoteMcpServersConfig: ['SECRET'], ...desk }));
  const say = (type, content, extra = {}) => fs.appendFileSync(log, JSON.stringify({ type, timestamp: new Date().toISOString(), message: { content }, ...extra }) + '\n');
  return { dir, at, cwd, say, log };
}
const tool = (id, name, input) => [{ type: 'tool_use', id, name, input }];

test('follows a session as its work changes, without leaking commands or settings', t => {
  const h = home(t), office = new Office(h.at), now = () => office.snapshot().agents[0];
  h.say('assistant', tool('1', 'Read', { file_path: path.join(h.cwd, 'notes.md') }));
  assert.deepEqual([now().kind, now().detail, now().title, now().project], ['read', 'notes.md', 'Desk title', "it's a project"]);
  h.say('user', [{ type: 'tool_result', tool_use_id: '1' }]);
  h.say('assistant', tool('2', 'Bash', { command: 'curl -H "key: SECRET"', description: 'Fetch the thing' }));
  assert.deepEqual([now().kind, now().detail], ['run', 'Fetch the thing']);
  h.say('assistant', tool('3', 'AskUserQuestion', { questions: [{ question: 'Blue or green?' }] }));
  assert.deepEqual([now().kind, now().detail], ['needs', 'Blue or green?']);
  assert.ok(!JSON.stringify(office.snapshot()).includes('SECRET'));
});

test('a half-written line waits for the rest', t => {
  const h = home(t), office = new Office(h.at); office.snapshot();
  const line = JSON.stringify({ type: 'assistant', timestamp: new Date().toISOString(), message: { content: tool('1', 'Edit', { file_path: 'a.css' }) } }) + '\n';
  fs.appendFileSync(h.log, line.slice(0, 40));
  // the reader looks for a new transcript at most every few seconds, so move its clock on
  const later = Date.now() + 4000; assert.equal(office.snapshot(later).agents[0].kind, 'think');
  fs.appendFileSync(h.log, line.slice(40)); assert.equal(office.snapshot(later).agents[0].detail, 'a.css');
});

test('resting, finished, asking, approval, failed, older versions', t => {
  const kind = (o, s) => { const h = home(t, o); if (s) h.say(...s); return new Office(h.at).snapshot().agents[0].kind; };
  assert.equal(kind({ status: 'idle' }), 'idle');
  assert.equal(kind({ status: 'idle', desk: { lastActivityAt: 90000 } }), 'done');
  assert.equal(kind({ status: 'idle', desk: { standingAsk: { id: 'x' }, lastAssistantUuid: 'x' } }), 'needs');
  assert.equal(kind({ status: 'waiting' }), 'needs');
  assert.equal(kind({ status: 'idle' }, ['assistant', [], { isApiErrorMessage: true }]), 'failed');
  assert.equal(kind({ status: null }, ['assistant', tool('1', 'Write', { file_path: 'x' })]), 'edit');
});

test('missing folders mean an empty office, not a crash', () => {
  const none = path.join(os.tmpdir(), 'does-not-exist-office');
  assert.deepEqual(new Office({ registry: none, projects: none, desktop: [none] }).snapshot(), { agents: [], offDuty: [] });
});

test('finds Claude on each system', () => {
  const at = (platform, home, env = {}) => locations({ platform, home, env });
  assert.equal(at('darwin', '/Users/a').desktop[0], '/Users/a/Library/Application Support/Claude/claude-code-sessions');
  assert.equal(at('linux', '/home/a').desktop[0], '/home/a/.config/Claude/claude-code-sessions');
  assert.equal(at('win32', 'C:\\U\\a', { APPDATA: 'C:\\U\\a\\AppData\\Roaming' }).desktop[0], 'C:\\U\\a\\AppData\\Roaming\\Claude\\claude-code-sessions');
  assert.equal(at('linux', '/home/a', { CLAUDE_CONFIG_DIR: '/x' }).registry, '/x/sessions');
});

test('commands for each system', async () => {
  assert.deepEqual(['darwin', 'win32', 'linux'].map(p => opener('x', p)[0]), ['/usr/bin/open', 'rundll32.exe', 'xdg-open']);
  assert.equal(resumeCommand("/a/it's", 'ID', 'linux'), `cd '/a/it'\\''s' && claude --resume ID`);
  assert.equal(resumeCommand("C:\\it's", 'ID', 'win32'), "cd 'C:\\it''s'; claude --resume ID");
  await assert.rejects(openLink('https://example.com'));
  await assert.rejects(openLink('http://127.0.0.1:1 & calc'));
});

test('every character has lines for everything, and keeps its face', t => {
  const kinds = ['read', 'edit', 'run', 'web', 'browse', 'film', 'plan', 'think', 'delegate', 'needs', 'done', 'failed', 'idle'];
  for (const persona in CAST) for (const kind of kinds) {
    assert.ok(CAST[persona].lines[kind], `${persona} ${kind}`);
    assert.ok(!speak({ id: 'a', persona, kind, detail: 'thing.js', since: 0 }).includes('{x}'));
  }
  assert.equal(classify('mcp__some_new__toolName', {}).detail, 'tool name');
  const file = path.join(home(t).dir, 'c.json'), a = [{ id: '1' }, { id: '2' }], b = [{ id: '1' }, { id: '2' }];
  new Casting(file).assign(a); new Casting(file).assign(b);
  assert.deepEqual(a, b); assert.notEqual(a[0].persona, a[1].persona);
});

test('the server: live feed, local only, terminal fallback, one office at a time', { timeout: 40000 }, async t => {
  const h = home(t, { app: false }), PORT = 20000 + process.pid % 20000;
  const env = { ...process.env, PORT, CLAUDE_CONFIG_DIR: path.join(h.dir, 'claude'), AGENT_OFFICE_HOME: h.at.own };
  const run = () => {
    const c = spawn(process.execPath, [path.join(ROOT, 'server.mjs'), '--no-open'], { env }); c.out = '';
    for (const s of [c.stdout, c.stderr]) s.on('data', d => c.out += d);
    return c;
  };
  const server = run(); t.after(() => server.kill());
  const until = async (f, ms = 12000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (f()) return; await new Promise(r => setTimeout(r, 50)); }
    throw new Error('Timed out. Server said: ' + server.out);
  };
  await until(() => server.out.includes('is open'));
  const base = `http://127.0.0.1:${PORT}`;
  const ask = (p, { method = 'GET', headers = {} } = {}) => new Promise((ok, no) => http.request({ host: '127.0.0.1', port: PORT, path: p, method, headers, agent: false }, r => {
    let body = ''; r.on('data', d => body += d); r.on('end', () => ok({ code: r.statusCode, body }));
  }).on('error', no).end());
  assert.equal((await ask('/')).code, 200); assert.equal((await ask('/world3d.js')).code, 200);
  assert.equal((await ask('/', { headers: { host: 'evil.example' } })).code, 403);
  for (const p of ['/../package.json', '/..%5cpackage.json', '/%2e%2e/package.json', '/..\\package.json']) assert.notEqual((await ask(p)).code, 200, p);
  assert.equal((await ask('/open/' + CLI, { method: 'POST' })).code, 403);
  assert.equal((await ask('/open/' + CLI, { method: 'POST', headers: { origin: 'https://evil.example' } })).code, 403);
  const out = JSON.parse((await ask('/open/' + CLI, { method: 'POST', headers: { origin: base } })).body);
  assert.equal(out.command, resumeCommand(h.cwd, CLI));
  let seen = ''; const feed = http.get({ host: '127.0.0.1', port: PORT, path: '/events', agent: false }, r => r.on('data', d => seen += d)); feed.on('error', () => {}); t.after(() => feed.destroy());
  await until(() => seen.includes('"agents"'));
  h.say('assistant', tool('1', 'Edit', { file_path: 'live.css' })); await until(() => seen.includes('live.css'), 8000);
  const second = run(); await until(() => second.out.includes('already open')); await until(() => second.exitCode === 0);
});
