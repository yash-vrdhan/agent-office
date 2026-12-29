// Turns a raw Claude Code tool call into { kind, detail }.
// `detail` is deliberately short and low-risk: file names, never file contents;
// a command's own description, never the full command line.
import path from 'node:path';

const clip = (s, n = 70) => {
  s = String(s ?? '').replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
};
const base = p => clip(path.basename(String(p ?? '')), 40);
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
// "mcp__plugin_insta-edits_edits__setTextFont" -> "set text font"
const human = name => clip(name.split('__').pop()
  .replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').toLowerCase(), 40);

const READ = new Set(['Read', 'Grep', 'Glob', 'LS', 'NotebookRead', 'ReportFindings']);
const EDIT = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
const RUN = new Set(['Bash', 'BashOutput', 'KillShell', 'Monitor', 'TaskStop']);
const PLAN = new Set(['TodoWrite', 'ToolSearch', 'Skill', 'EnterPlanMode', 'TaskCreate', 'TaskUpdate',
  'TaskList', 'TaskGet', 'MarkChapter', 'ScheduleWakeup', 'SendUserFile']);

export function classify(name = '', input = {}) {
  input = input || {};
  if (name === 'AskUserQuestion') return { kind: 'needs', detail: clip(input.questions?.[0]?.question || 'A question for you', 220) };
  if (name === 'ExitPlanMode') return { kind: 'needs', detail: 'The plan is ready for your approval' };
  if (READ.has(name)) return { kind: 'read', detail: input.file_path ? base(input.file_path) : clip(input.pattern || input.path || 'the code', 40) };
  if (EDIT.has(name)) return { kind: 'edit', detail: base(input.file_path || input.notebook_path || 'a file') };
  if (RUN.has(name)) return { kind: 'run', detail: clip(input.description || String(input.command || '').trim().split(/\s+/)[0] || 'a command') };
  if (name === 'WebSearch') return { kind: 'web', detail: clip(input.query, 60) };
  if (name === 'WebFetch') return { kind: 'web', detail: host(input.url) || 'a web page' };
  if (name === 'Agent' || name === 'Task') return { kind: 'delegate', detail: clip(input.description || 'a side task', 60) };
  if (PLAN.has(name) || /^mcp__(ccd_|visualize|terminal)/.test(name)) return { kind: 'plan', detail: human(name) };
  if (/Browser|chrome|computer-use|Simulator/i.test(name)) return { kind: 'browse', detail: human(name) };
  if (/edits__|video|capcut|premiere|resolve|ffmpeg|film/i.test(name)) return { kind: 'film', detail: human(name) };
  if (name.startsWith('mcp__')) return { kind: 'web', detail: human(name) };
  return { kind: 'plan', detail: human(name) };
}
export { clip };
