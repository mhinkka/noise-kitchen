// The page of the bench: renders a part of every example song, listens to it as the app does with a recording, and prints how much of it was right.
import { renderSong } from '../../src/audio/offline';
import { EXAMPLE_SONGS } from '../../src/songs';
import { keyText, rowOf, truthOf, type Row } from './bench';

const table = document.querySelector('tbody')!, rows: Row[] = [];
const cell = (tr: HTMLTableRowElement, text: string, right = true) => { const td = tr.insertCell(); td.textContent = text; if (!right) td.className = 'no'; };
const count = (f: (r: Row) => boolean) => rows.filter(f).length;

for (const { name, make } of EXAMPLE_SONGS) {
  const song = make(), truth = truthOf(name, song), sound = await renderSong(song, { from: truth.from, to: truth.to, tail: 0 }, { sampleRate: 44100 });
  const r = rowOf(truth, Array.from({ length: sound.numberOfChannels }, (_, c) => sound.getChannelData(c)), sound.sampleRate), tr = table.insertRow();
  rows.push(r);
  cell(tr, name);
  cell(tr, String(Math.round(truth.bpm)));
  cell(tr, r.bpm + (r.double ? ' (half or double)' : ''), r.tempo || r.double);
  cell(tr, r.bars ? 'right' : 'wrong', r.bars);
  cell(tr, `${keyText(truth.key)}, heard ${keyText(r.heard.ways[0]?.harmony.keys[0]?.key)}`, r.relative);
  cell(tr, r.chords === undefined ? '' : `${Math.round(r.chords * 100)}%`, (r.chords ?? 1) > 0.6);
}
const known = rows.flatMap(r => r.chords ?? []);
document.getElementById('sum')!.textContent = `Tempo right ${count(r => r.tempo)}, half or double ${count(r => r.double)}; bars ${count(r => r.bars)}; key ${count(r => r.key)}, or its relative ${count(r => r.relative)}; of ${rows.length}. `
  + `Chords ${Math.round((known.reduce((a, b) => a + b, 0) / known.length) * 100)}% of ${known.length}.`;
