// Follows one JSONL transcript by reading only what was appended.
// Real transcripts here reach ~290 MB, so the first read takes just the tail.
import fs from 'node:fs';
import { classify } from './activity.mjs';

const FIRST_TAIL = 768 * 1024;
const MAX_STEP = 16 * 1024 * 1024;

export class Transcript {
  constructor(file) {
    this.file = file; this.offset = -1; this.rest = Buffer.alloc(0);
    this.pending = new Map(); this.last = null; this.steps = [];
    this.error = null; this.apiError = null; this.mtime = 0; this.turnEnded = false;
  }
  poll() {
    let st; try { st = fs.statSync(this.file); } catch { return; }
    this.mtime = st.mtimeMs;
    let skipPartial = false;
    if (this.offset < 0 || st.size < this.offset) {
      this.offset = Math.max(0, st.size - FIRST_TAIL); skipPartial = this.offset > 0; this.rest = Buffer.alloc(0);
    }
    if (st.size === this.offset) return;
    if (st.size - this.offset > MAX_STEP) { this.offset = st.size - FIRST_TAIL; skipPartial = true; this.rest = Buffer.alloc(0); }
    const buf = Buffer.alloc(st.size - this.offset);
    const fd = fs.openSync(this.file, 'r');
    try { this.offset += fs.readSync(fd, buf, 0, buf.length, this.offset); } finally { fs.closeSync(fd); }
    let data = Buffer.concat([this.rest, buf]);
    if (skipPartial) data = data.subarray(data.indexOf(10) + 1);
    const end = data.lastIndexOf(10);
    this.rest = Buffer.from(data.subarray(end + 1));
    if (end < 0) return;
    for (const line of data.subarray(0, end).toString('utf8').split('\n')) this.line(line);
  }
  line(line) {
    if (!line.includes('"type":"assistant"') && !line.includes('"type":"user"')) return;
    let d; try { d = JSON.parse(line); } catch { return; }
    if (d.type !== 'assistant' && d.type !== 'user') return;
    const at = Date.parse(d.timestamp) || Date.now();
    const blocks = Array.isArray(d.message?.content) ? d.message.content : [];
    if (d.type === 'assistant') {
      this.apiError = d.isApiErrorMessage ? at : null;
      this.turnEnded = d.message?.stop_reason === 'end_turn';
      for (const b of blocks) if (b.type === 'tool_use') {
        const step = { ...classify(b.name, b.input), at };
        this.pending.set(b.id, step); this.last = step;
        // Bookkeeping calls ride along with real work; don't let them hide it.
        if (step.kind !== 'plan') { this.steps.push(step); if (this.steps.length > 4) this.steps.shift(); }
      }
    } else {
      const results = blocks.filter(b => b.type === 'tool_result');
      for (const b of results) {
        const step = this.pending.get(b.tool_use_id); this.pending.delete(b.tool_use_id);
        if (b.is_error) this.error = { at, detail: step?.detail || '', kind: step?.kind || 'run' };
      }
      if (!results.length) { this.pending.clear(); this.turnEnded = false; } // a new prompt
    }
  }
  current(now = Date.now()) {
    const open = [...this.pending.values()];
    const ask = open.find(s => s.kind === 'needs'); if (ask) return ask;
    const work = open.filter(s => s.kind !== 'plan').pop() || open.pop();
    if (work) return work;
    // Most tools finish within a second; let the last one linger so it can be seen.
    if (this.last && now - this.last.at < 7000) {
      const s = this.steps.at(-1);
      return this.last.kind === 'plan' && s && now - s.at < 7000 ? s : this.last;
    }
    return { kind: 'think', detail: '', at: this.last?.at || this.mtime };
  }
}
