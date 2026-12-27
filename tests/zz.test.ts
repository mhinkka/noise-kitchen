import { it } from 'vitest';
import { readFileSync } from 'node:fs';
import { sanitizeSong } from '../src/core/song';
import { example, player } from '../src/songs/songKit';
it('x', () => {
  const s = sanitizeSong(JSON.parse(readFileSync('C:/Users/markk/Downloads/eisenherz.json', 'utf8')).song)!;
  const out: string[] = [];
  for (const t of s.tracks) {
    const strip = (p: any) => { const seen: Record<string, number> = {}, ids = new Map<string, string>(); const ms = p.modules.map((m: any) => { const k = m.type + (seen[m.type] = (seen[m.type] ?? 0) + 1); ids.set(m.id, k); const { id, x, y, ...r } = m; return [k, r]; }); return { ms: new Map<string, any>(ms), cs: p.cables.map((c: any) => `${ids.get(c.from.m)}.${c.from.p}>${ids.get(c.to.m)}.${c.to.p}`).sort() }; };
    let base: any; try { base = example(t.instrument.name!); } catch { out.push('NO PRESET ' + t.instrument.name); continue; }
    const a = strip(t.instrument), b = strip(base);
    out.push(`## ${t.name} | ${t.instrument.name} desc same ${t.instrument.desc === base.desc}`);
    for (const k of new Set([...a.ms.keys(), ...b.ms.keys()])) { const x = a.ms.get(k), y = b.ms.get(k); if (!x || !y) { out.push(`${k} ${x ? 'ADDED ' + JSON.stringify(x) : 'GONE'}`); continue; } for (const f of new Set([...Object.keys(x), ...Object.keys(y)])) { if (f === 'params') { for (const q of new Set([...Object.keys(x.params), ...Object.keys(y.params)])) if (x.params[q] !== y.params[q]) out.push(`${k}.${q} ${y.params[q]} -> ${x.params[q]}`); } else if (JSON.stringify(x[f]) !== JSON.stringify(y[f])) out.push(`${k} {${f}} ${JSON.stringify(y[f])?.slice(0, 120)} -> ${JSON.stringify(x[f])?.slice(0, 200)}`); } }
    const d1 = a.cs.filter((c: string) => !b.cs.includes(c)), d2 = b.cs.filter((c: string) => !a.cs.includes(c));
    if (d1.length || d2.length) out.push(`cables + ${d1} - ${d2}`);
  }
  void player;
  console.log(out.join('\n'));
});
