// The page of the bench: turns ten knobs of ten built-in instruments at random, and has the search bring the sound back. By ear, too: each row plays the sound
// as it was, as it was turned, and as it was found. ?part=2/3 takes the second of three parts, ?tries= another number of notes, ?seed= other turns.
import { renderAtOnce } from '../../src/audio/offline';
import { matchSound } from '../../src/audio/soundMatcher';
import { shapingKnobs, placeOf, songOfNote, withKnobs, type TryNote } from '../../src/core/soundMatch';
import type { Patch } from '../../src/core/types';
import { presetNamed, PRESETS } from '../../src/presets';

const RATE = 44100, TURNED = 10, query = new URLSearchParams(location.search), tries = +(query.get('tries') ?? 400);
const [part, parts] = (query.get('part') ?? '1/1').split('/').map(Number), names = query.get('names')?.split('|');
/** Instruments of all kinds that have enough knobs, spread evenly over the list. */
const able = PRESETS.filter(p => ['Bass', 'Brass & wind', 'Keys & plucks', 'Leads', 'Pads & strings'].includes(p.category) && shapingKnobs(p.patch).length >= TURNED && !p.patch.modules.some(m => m.type.startsWith('seq'))), chosen = names ? names.map(n => presetNamed(n)!) : Array.from({ length: 10 }, (_, i) => able[Math.floor(((i + 0.5) / 10) * able.length)]);
const random = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const table = document.querySelector('tbody')!, ctx = new AudioContext({ sampleRate: RATE });
const cell = (tr: HTMLTableRowElement, text: string, right = true) => { const td = tr.insertCell(); td.textContent = text; if (!right) td.className = 'no'; return td; };
const sounds = async (patch: Patch, note: TryNote) => { const song = songOfNote(patch, note); return renderAtOnce({ song, start: 0, to: song.tracks[0].clips[0].length, tail: 0 }, { sampleRate: RATE }); };
function play({ channels }: { channels: Float32Array[] }) {
  const b = ctx.createBuffer(channels.length, channels[0].length, RATE), s = ctx.createBufferSource();
  channels.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i));
  s.buffer = b; s.connect(ctx.destination); void ctx.resume(); s.start();
}

const found: number[] = [];
for (const [i, { name, patch, category }] of chosen.entries()) {
  if (i % parts !== part - 1) continue;
  const rnd = random(1000 * (i + 1) + +(query.get('seed') ?? 7)), knobs = shapingKnobs(patch), order = knobs.map((_, k) => k).sort(() => rnd() - 0.5), turn = new Set(order.slice(0, TURNED));
  const off = withKnobs(patch, knobs, knobs.map((k, n) => (turn.has(n) ? rnd() : placeOf(patch, k)))), note: TryNote = { pitch: category === 'Bass' ? 40 : 60, vel: 0.8, hold: 0.7, secs: 1.8 };
  const sound = await sounds(patch, note), tr = table.insertRow(), began = performance.now();
  cell(tr, name); cell(tr, String(knobs.length));
  const m = await matchSound({ sound, pitch: note.pitch, starts: [{ name, patch: off }], tries }, RATE, { rnd, secs: 60 });
  if (!m) { cell(tr, 'silent', false); found.push(0); continue; }
  found.push(m.now.score);
  cell(tr, String(m.before.score)); cell(tr, String(m.now.score), m.now.score >= 85); cell(tr, m.now.differs.map(d => d.text).slice(0, 2).join('; ')); cell(tr, `${m.tries}, ${m.turned.length} turned`); cell(tr, ((performance.now() - began) / 1000).toFixed(1));
  const td = cell(tr, '');
  for (const [text, p, n] of [['Was', patch, note], ['Turned', off, note], ['Found', m.patch, m.note]] as const) { const b = document.createElement('button'); b.textContent = text; b.onclick = async () => play(await sounds(p, n)); td.append(b); }
}
document.getElementById('sum')!.textContent = `${found.filter(v => v >= 85).length} of ${found.length} are 85 or more alike, ${found.filter(v => v >= 75).length} are 75 or more.`;
