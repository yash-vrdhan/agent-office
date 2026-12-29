// Gives each session a character and remembers it, so an agent keeps its
// face and personality across restarts. Avoids twins while the cast allows.
import fs from 'node:fs';
import path from 'node:path';
import { CAST } from '../public/cast.js';

const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

export class Casting {
  constructor(file) { this.file = file; try { this.map = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { this.map = {}; } }
  assign(agents) {
    let dirty = false;
    const used = new Map();
    const count = p => used.set(p, (used.get(p) || 0) + 1);
    for (const a of agents) if (this.map[a.id]) count(this.map[a.id].persona);
    for (const a of agents) {
      let c = this.map[a.id];
      if (!c || !CAST[c.persona]) {
        const ids = Object.keys(CAST), start = hash(a.id) % ids.length;
        const order = ids.map((_, i) => ids[(start + i) % ids.length]);
        const least = Math.min(...ids.map(p => used.get(p) || 0));
        const persona = order.find(p => (used.get(p) || 0) === least);
        const taken = new Set(Object.values(this.map).filter(x => x.persona === persona).map(x => x.name));
        const names = CAST[persona].names;
        const name = names.find(n => !taken.has(n)) || names[hash(a.id) % names.length];
        c = this.map[a.id] = { persona, name }; count(persona); dirty = true;
      }
      a.persona = c.persona; a.name = c.name;
    }
    if (dirty) { try { fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(this.file, JSON.stringify(this.map, null, 1)); } catch { /* read-only home: faces just won't be remembered */ } }
  }
}
