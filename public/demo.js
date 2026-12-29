// ?demo: a made-up office for seeing every state. Nothing here is real.
import { CAST } from './cast.js';
const SCENES = [
  ['read', 'router.ts'], ['edit', 'checkout.css'], ['run', 'Run the test suite'], ['web', 'pixel art palettes'], ['film', 'add text'], ['needs', 'Should I replace the old logo everywhere?'],
  ['done', 'The pricing page is ready to review.'], ['failed', 'The last turn stopped on an API error'], ['idle', ''], ['delegate', 'Check the docs'], ['think', ''], ['plan', 'update plan'], ['browse', 'screenshot'],
];
export function demo(apply) {
  const ids = Object.keys(CAST), rooms = ['Demo shop', 'Demo shop', 'Demo shop', 'Demo shop', 'Demo film', 'Demo film', 'Demo film', 'Demo notes', 'Demo notes', 'Demo notes'];
  const since = ids.map(() => Date.now()), at = ids.map((_, i) => i);
  const push = () => apply({ offDuty: [], agents: ids.map((p, i) => {
    const [kind, detail] = SCENES[at[i] % SCENES.length];
    return { id: 'demo' + i, persona: p, name: CAST[p].names[0], title: `Demo task ${i + 1}`, project: rooms[i], cwd: rooms[i], app: true, kind, detail, since: since[i], steps: rooms[i] === 'Demo film' ? [{ kind: 'film', detail: 'trim clip', at: 0 }] : [], helpers: kind === 'delegate' ? [{ job: 'Check the docs' }, { job: 'Count the icons' }] : [] };
  }) });
  document.body.insertAdjacentHTML('beforeend', '<p style="position:fixed;z-index:9;top:12px;left:16px;padding:6px 14px;background:#59b6f0;color:#1c1a33;font-weight:700">Demo office: these agents are made up</p>');
  push();
  if (!new URLSearchParams(location.search).has('freeze')) setInterval(() => { const i = Math.random() * ids.length | 0; at[i]++; since[i] = Date.now(); push(); }, 2500);
}
