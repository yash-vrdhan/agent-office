// Read-only view of every Claude Code session on this computer.
//   ~/.claude/sessions/<pid>.json      live processes and their busy/idle status
//   ~/.claude/projects/**/<id>.jsonl   what each session is actually doing
//   Claude app: claude-code-sessions/  titles, unanswered questions, last time you looked
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Transcript } from './transcript.mjs';
import { clip } from './activity.mjs';
import { locations } from './platform.mjs';

const HOME = os.homedir();
const LOCAL_ID = /^local_[0-9a-f-]{36}$/;
const UUID = /^[0-9a-f-]{36}$/;

const ls = d => { try { return fs.readdirSync(d); } catch { return []; } };
const json = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const mtime = f => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

export class Office {
  #desk = new Map();       // file -> { m, d }
  #deskAt = 0;
  #transcripts = new Map();
  #helpers = new Map();    // file -> Transcript
  targets = new Map();     // id -> how to open it
  constructor(at = locations()) { this.at = at; }

  #desktop(now) {
    if (now - this.#deskAt < 1500) return [...this.#desk.values()].map(x => x.d);
    this.#deskAt = now;
    const seen = new Set();
    for (const root of this.at.desktop) for (const a of ls(root)) for (const b of ls(path.join(root, a))) for (const f of ls(path.join(root, a, b))) {
      if (!f.startsWith('local_') || !f.endsWith('.json')) continue;
      const file = path.join(root, a, b, f), m = mtime(file); seen.add(file);
      if (this.#desk.get(file)?.m === m) continue;
      const d = json(file); if (!d) continue;
      // These files also hold connector settings: keep only the fields we need.
      const w = d.turnWrapUp || {}, p = d.postTurnSummary || {};
      this.#desk.set(file, { m, d: {
        id: d.sessionId, cli: d.cliSessionId, cwd: d.originCwd || d.cwd, title: d.title, archived: !!d.isArchived,
        lastActivityAt: d.lastActivityAt || 0, lastFocusedAt: d.lastFocusedAt || 0, parent: d.spawnedFrom?.sessionId || null,
        asking: !!d.standingAsk && d.standingAsk.id === d.lastAssistantUuid,
        question: clip(w.needsUser || p.needs_action || p.status_detail || '', 220),
        recap: clip(w.description || p.status_detail || '', 220),
      } });
    }
    for (const f of this.#desk.keys()) if (!seen.has(f)) this.#desk.delete(f);
    return [...this.#desk.values()].map(x => x.d);
  }

  #transcript(id, now) {
    let t = this.#transcripts.get(id);
    if (!t?.file && !(t && now - t.missAt < 3000)) {
      const dir = UUID.test(id) && ls(this.at.projects).find(p => fs.existsSync(path.join(this.at.projects, p, id + '.jsonl')));
      t = dir ? new Transcript(path.join(this.at.projects, dir, id + '.jsonl')) : { missAt: now };
      this.#transcripts.set(id, t);
    }
    if (!t.file) return null;
    t.poll(); return t;
  }

  #subagents(t, now) {
    const dir = path.join(t.file.replace(/\.jsonl$/, ''), 'subagents'), out = [];
    for (const f of ls(dir)) {
      if (!f.startsWith('agent-') || !f.endsWith('.jsonl')) continue;
      const file = path.join(dir, f);
      if (now - mtime(file) > 5 * 60e3) { this.#helpers.delete(file); continue; }
      const meta = json(file.replace(/\.jsonl$/, '.meta.json')) || {};
      let h = this.#helpers.get(file); if (!h) this.#helpers.set(file, h = new Transcript(file));
      h.poll();
      if (meta.finished || (h.turnEnded && !h.pending.size && now - h.mtime > 4000)) continue;
      const c = h.current(now);
      out.push({ id: f.slice(6, -6), type: meta.agentType || 'helper', job: clip(meta.description || 'helping out', 60), kind: c.kind, detail: c.detail });
    }
    return out.slice(0, 6);
  }

  snapshot(now = Date.now()) {
    const desks = this.#desktop(now), byId = new Map(desks.map(d => [d.id, d])), live = new Map();
    for (const f of ls(this.at.registry)) {
      if (!/^\d+\.json$/.test(f)) continue; // never touch the .key files beside them
      const r = json(path.join(this.at.registry, f));
      if (!r?.sessionId || !alive(r.pid)) continue;
      const key = r.hostSessionId || r.sessionId;
      if (!live.has(key) || live.get(key).startedAt < r.startedAt) live.set(key, r);
    }
    const agents = [], offDuty = [];
    this.targets.clear();
    const target = (id, cli, cwd) => this.targets.set(id, LOCAL_ID.test(id)
      ? { link: `claude://claude.ai/epitaxy/${id}` } : { resume: UUID.test(cli) ? cli : null, cwd });

    for (const [id, r] of live) {
      const d = byId.get(id), t = this.#transcript(r.sessionId, now), cwd = d?.cwd || r.cwd || HOME;
      if (d?.archived) continue;
      const since = r.statusUpdatedAt || r.updatedAt || r.startedAt;
      // Older Claude Code versions don't write a status; judge by whether the transcript is still moving.
      const status = r.status || (t && !t.turnEnded && now - t.mtime < 120e3 ? 'busy' : 'idle');
      let s;
      if (status === 'waiting') s = { kind: 'needs', detail: clip(r.waitingFor || t?.current(now).detail || 'Waiting for your approval', 220), at: since };
      else if (status === 'busy') s = t ? t.current(now) : { kind: 'think', detail: '', at: since };
      else if (t?.apiError) s = { kind: 'failed', detail: 'The last turn stopped on an API error', at: t.apiError };
      else if (d?.asking) s = { kind: 'needs', detail: d.question || 'Has a question for you', at: d.lastActivityAt };
      else if (d ? d.lastActivityAt > d.lastFocusedAt + 1000 : now - since < 10 * 60e3) s = { kind: 'done', detail: d?.recap || '', at: since };
      else s = { kind: 'idle', detail: d?.recap || '', at: d?.lastActivityAt || since };
      const oops = status === 'busy' && t?.error && now - t.error.at < 6000 ? t.error.detail : null;
      agents.push({
        id, title: d?.title || r.name || 'Untitled session', project: path.basename(cwd) || 'home', cwd,
        app: LOCAL_ID.test(id), kind: s.kind, detail: s.detail, since: s.at, oops,
        steps: (t?.steps || []).slice(-3).map(({ kind, detail, at }) => ({ kind, detail, at })),
        helpers: t && status !== 'idle' ? this.#subagents(t, now) : [],
        parent: d?.parent ? byId.get(d.parent)?.title || null : null,
      });
      target(id, r.sessionId, cwd);
    }
    for (const d of desks) {
      if (live.has(d.id) || d.archived) continue;
      offDuty.push({ id: d.id, title: d.title || 'Untitled session', project: path.basename(d.cwd || '') || 'home', needs: d.asking, at: d.lastActivityAt });
      target(d.id, d.cli, d.cwd);
    }
    agents.sort((a, b) => a.id < b.id ? -1 : 1);
    offDuty.sort((a, b) => b.at - a.at);
    return { agents, offDuty };
  }
}
