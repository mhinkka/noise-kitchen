// Turns the parts of a MIDI file into the note text of src/songs/songKit.ts, for an example song. Run it from the project's folder:
//   npx vite-node tools/midiToScore.ts <spec.json> <out.ts>
// The spec names the file, the bars to a phrase and the parts: { file, header, bars, parts: [{ name, doc, part, move?, voice? }] }.
// "part" counts the parts as the Open MIDI file dialog lists them, from 0; "move" transposes, in semitones.
import { readFileSync, writeFileSync } from 'node:fs';
import { readMidiFile } from '../src/core/midiFile';
import { valueAt } from '../src/core/lanes';
import { midiSong } from '../src/core/midiImport';
import type { Note } from '../src/core/song';

/** Notes are moved to the nearest of these parts of a beat, which tells triplets and 64ths apart. */
const PARTS = 48;
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const nameOf = (pitch: number) => `${NAMES[pitch % 12]}${Math.floor(pitch / 12) - 1}`;

/** A note in whole parts of a beat, and its velocity in steps of 5%. */
interface Tick { pitch: number; at: number; len: number; vel: number }

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** A length in beats: a decimal where that is short, else a fraction such as 1:3. */
function lengthText(ticks: number): string {
  const v = ticks / PARTS;
  if (Number.isInteger(v * 16)) return String(v);
  const g = gcd(ticks, PARTS);
  return `${ticks / g}:${PARTS / g}`;
}

/** Notes as text: chords and lines as far as they follow each other, and "|" before each further voice. */
function textOf(notes: Tick[]): string {
  const chords = new Map<string, Tick[]>();
  for (const n of [...notes].sort((a, b) => a.at - b.at || b.pitch - a.pitch)) {
    const key = `${n.at} ${n.len} ${n.vel}`;
    chords.set(key, [...(chords.get(key) ?? []), n]);
  }
  const voices: { end: number; len: number; vel: number; words: string[] }[] = [];
  for (const c of chords.values()) {
    const { at, len, vel } = c[0];
    let v = voices.filter(x => x.end <= at).sort((a, b) => b.end - a.end)[0];
    if (!v) voices.push(v = { end: 0, len: PARTS, vel: 80, words: [] });
    const say = (length: number, word: string) => {
      if (v!.len !== length) v!.words.push(`${lengthText(length)}/`);
      v!.len = length;
      v!.words.push(word);
    };
    if (at > v.end) say(at - v.end, '-');
    if (v.vel !== vel) v.words.push(`${vel}%`);
    v.vel = vel;
    say(len, c.map(n => nameOf(n.pitch)).join('+'));
    v.end = at + len;
  }
  return voices.map(v => v.words.join(' ')).join(' | ');
}

/** A part's phrases, each text once, and the bars at which they start. Phrases end at multiples of so many bars, unless a note is held over. */
function scoreOf(notes: Tick[], barTicks: number, bars: number) {
  const phrases: string[] = [], order: [number, number][] = [];
  const last = Math.max(...notes.map(n => n.at + n.len)) / barTicks;
  for (let from = 0; from < last;) {
    if (!notes.some(n => n.at >= from * barTicks && n.at < (from + 1) * barTicks)) { from++; continue; }
    let to = (Math.floor(from / bars) + 1) * bars;
    while (notes.some(n => n.at < to * barTicks && n.at + n.len > to * barTicks)) to++;
    const text = textOf(notes.filter(n => n.at >= from * barTicks && n.at < to * barTicks).map(n => ({ ...n, at: n.at - from * barTicks })));
    if (!phrases.includes(text)) phrases.push(text);
    order.push([from, phrases.indexOf(text)]);
    from = to;
  }
  return { phrases, order };
}

interface Spec { file: string; header: string[]; bars: number; parts: { name: string; doc: string; part: number; move?: number }[] }
const [, , specFile, out] = process.argv;
const spec: Spec = JSON.parse(readFileSync(specFile, 'utf8'));
const file = readMidiFile(new Uint8Array(readFileSync(spec.file)));
const song = 'error' in file ? file : midiSong(file);
if ('error' in song) throw new Error(song.error);

const body = spec.parts.map(({ name, doc, part, move = 0 }) => {
  const p = song.parts[part];
  // How loud each note is, with the volume of the part at the time, as files write their dynamics in one or the other
  const loud = (n: Note) => n.vel * Math.sqrt(p.lanes?.vol ? valueAt(p.lanes.vol, n.start + 1e-6, 1) : 1), most = Math.max(...p.notes.map(loud));
  const ticks = p.notes.map((n): Tick => {
    const at = Math.round(n.start * PARTS), end = Math.max(at + 1, Math.round((n.start + n.length) * PARTS));
    // Files keep loud and soft close together: spread them out
    return { pitch: n.pitch + move, at, len: end - at, vel: Math.round((loud(n) / most) ** 1.6 * 19) * 5 };
  });
  // Rounding must not make a note reach into the next of its pitch, nor two of them start as one
  const kept = ticks.filter((n, i) => ticks.findIndex(x => x.pitch === n.pitch && x.at === n.at) === i);
  for (const n of kept) for (const x of kept) if (x.pitch === n.pitch && x.at > n.at && x.at < n.at + n.len) n.len = x.at - n.at;
  const { phrases, order } = scoreOf(kept, song.beatsPerBar * PARTS, spec.bars);
  return `/** ${doc} */\nexport const ${name}: Score = {\n  phrases: [\n${phrases.map(t => `    '${t}',\n`).join('')}  ],\n  order: ${JSON.stringify(order).replaceAll(',', ', ').replaceAll('], [', '], [')},\n};\n`;
});
writeFileSync(out, `${spec.header.map(l => `// ${l}`).join('\n')}\nimport type { Score } from './songKit';\n\n${body.join('\n')}`);
console.log(out, song.bpm, song.beatsPerBar, song.parts.map(p => p.name).join(', '));
