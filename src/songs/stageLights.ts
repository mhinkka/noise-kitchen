// Example song: an electronic piece in D minor made for the grid of clips to launch. Every clip goes over the same four chords, so that any of them
// fits with any other. The timeline holds one way to play it: the scenes laid out one after another, as core/performed.ts puts a performance there.
import { putTimedChords } from '../core/chordTrack';
import { usualDuck } from '../core/ducking';
import { arrangeScenes } from '../core/performed';
import type { Song } from '../core/song';
import { bars, detached, example, makeSong, melody, progression, swell, withScenes } from './songKit';

/** The four chords, a bar each: their name, bass note in two octaves, notes for the keys and for the pad, and those the arpeggio climbs. */
const ROUND = [
  { name: 'Dm7', low: 'D2', high: 'D3', keys: 'D4+F4+A4+C5', pad: 'D3+F3+A3+D4', up: ['D4', 'F4', 'A4', 'C5'] },
  { name: 'Bbmaj7', low: 'A#1', high: 'A#2', keys: 'D4+F4+A4+A#4', pad: 'D3+F3+A#3+D4', up: ['A#3', 'D4', 'F4', 'A4'] },
  { name: 'F', low: 'F2', high: 'F3', keys: 'C4+F4+A4+C5', pad: 'C3+F3+A3+C4', up: ['C4', 'F4', 'A4', 'C5'] },
  { name: 'C', low: 'C2', high: 'C3', keys: 'C4+E4+G4+C5', pad: 'C3+E3+G3+C4', up: ['C4', 'E4', 'G4', 'C5'] },
];
type Chord = typeof ROUND[number];
/** Four bars, each written for its chord. */
const round = (bar: (c: Chord) => string) => melody(ROUND.map(bar).join(' '));

const BASS = {
  walk: detached(round(({ low, high }) => `0.75/ ${low} 0.25/ - 0.5/ - ${low} ${high} - 0.25/ ${low} ${low} 0.5/ ${high}`), 0.85),
  drive: detached(round(({ low, high }) => `0.5/ - ${low} - ${low} - ${low} 0.25/ - ${low} 0.5/ ${high}`), 0.85),
  still: round(({ low }) => `4/ ${low}`),
};
const KEYS = round(({ keys }) => `0.5/ - 0.25/ ${keys} 0.5/ - 0.25/ ${keys} 0.5/ - 0.25/ ${keys} 0.75/ - 0.25/ ${keys} 0.75/ -`);
const PAD = round(({ pad }) => `4/ ${pad}`);
const ARP = {
  drops: swell(detached(round(({ up: [a, b, c, d] }) => `0.5/ ${d} - ${b} ${c} - ${a} ${c} -`), 0.6), 0.5),
  run: swell(detached(round(({ up: [a, b, c, d] }) => `0.25/ ${Array(2).fill(`${a} ${c} ${b} ${d} ${a} ${c} ${b} ${c}`).join(' ')}`), 0.7), 0.7),
  rise: swell(detached(round(({ up: [a, b, c, d] }) => `0.25/ ${Array(2).fill(`${a} ${c} ${b} ${d} ${a} ${c} ${b} ${c}`).join(' ')}`), 0.7), 0.35, 0.85),
};
const LEAD = {
  call: melody(`1/ - 0.5/ A4 C5 1/ D5 0.5/ C5 A4   1.5/ D5 0.5/ A#4 2/ -   1/ - 0.5/ A4 C5 1/ F5 0.5/ E5 C5   1.5/ D5 0.5/ C5 1/ G4 -`),
  tune: melody(`1/ A4 0.5/ D5 1/ F5 0.5/ E5 1/ D5   1.5/ D5 0.5/ C5 1/ A#4 C5   1.5/ A4 0.5/ C5 2/ F5   1.5/ E5 0.5/ D5 1/ C5 E5
    1/ A4 0.5/ D5 1/ F5 0.5/ G5 1/ A5   1.5/ A5 0.5/ G5 1/ F5 D5   1.5/ C5 0.5/ F5 1/ G5 A5   2/ G5 1/ E5 -`),
  far: swell(melody('3/ A4 1/ F4   3/ F4 1/ D4   3/ A4 1/ C5   4/ G4'), 0.6),
};

/** Kick C2, snare D2, clap D#2, closed hat F#2, open hat A#2, crash C#3. */
const HATS = '0.25/ 55% F#2 25% F#2 45% F#2 30% F#2 55% F#2 25% F#2 45% F#2 30% F#2 55% F#2 25% F#2 45% F#2 30% F#2 55% F#2 25% F#2 45% F#2 30% F#2';
const DRUMS = {
  hats: melody(HATS),
  four: melody(`90% C2 C2 C2 C2 | - 80% D#2 - D#2 | ${HATS}`),
  big: melody(`95% C2 C2 C2 C2 | - 90% D2+D#2 - D2+D#2 | 0.5/ - 60% A#2 - A#2 - A#2 - A#2 | 0.25/ ${'45% F#2 25% F#2 - - '.repeat(4)}`),
  half: melody(`2/ 85% C2 80% D#2 | 2.5/ - 0.5/ 70% C2 | 0.5/ ${'45% F#2 30% F#2 '.repeat(4)}`),
  build: [...melody(`85% ${'C2 '.repeat(12)}`), ...swell(melody(`1/ ${'D2 '.repeat(8)} 0.5/ ${'D2 '.repeat(8)} 0.25/ ${'D2 '.repeat(16)}`), 0.3, 0.9)],
};

/** One way to play it: the scenes in turn, each with its rounds. */
const SHOW: readonly (readonly [scene: string, rounds: number])[] = [['Intro', 2], ['Groove', 2], ['Verse', 2], ['Build', 1], ['Drop', 2], ['Break', 2], ['Build', 1], ['Drop', 2], ['Outro', 1]];

/** The song. */
export function stageLights(name: string): Song {
  const plain = makeSong(name, 118, [
    { name: 'Drums', instrument: example('GM drum kit'), clips: [], vol: 0.78 },
    { name: 'Bass', instrument: example('Fat bass'), clips: [], vol: 0.42 },
    { name: 'Keys', instrument: example('House stabs'), clips: [], vol: 0.5, pan: -0.2 },
    { name: 'Arpeggio', instrument: example('Macro pluck'), clips: [], vol: 0.26, pan: 0.3 },
    { name: 'Pad', instrument: example('Poly PWM strings'), clips: [], vol: 0.3 },
    { name: 'Lead', instrument: example('Square lead'), clips: [], vol: 0.6, pan: 0.05 },
  ], { key: { root: 2, scale: 'minor' }, swing: { unit: 1 / 4, share: 0.54 } });
  // The bass and the pad make room for the kick drum
  const drums = plain.tracks[0], ducked: Song = { ...plain, tracks: plain.tracks.map(t => (t.name === 'Bass' || t.name === 'Pad' ? { ...t, duck: { ...usualDuck(drums), depth: t.name === 'Pad' ? 8 : 5 } } : t)) };
  const hats = bars(0, 1, DRUMS.hats), four = bars(0, 1, DRUMS.four), walk = bars(0, 4, BASS.walk), keys = bars(0, 4, KEYS), pad = bars(0, 4, PAD), drops = bars(0, 4, ARP.drops);
  const grid = withScenes(ducked, [
    { name: 'Intro', rounds: 2, clips: { Drums: hats, Arpeggio: drops, Pad: pad } },
    { name: 'Groove', rounds: 2, clips: { Drums: four, Bass: walk, Keys: keys } },
    { name: 'Verse', rounds: 2, clips: { Drums: four, Bass: walk, Keys: keys, Arpeggio: drops, Lead: bars(0, 4, LEAD.call) } },
    { name: 'Build', rounds: 1, clips: { Drums: bars(0, 4, DRUMS.build), Arpeggio: bars(0, 4, ARP.rise), Pad: pad } },
    { name: 'Drop', rounds: 2, clips: { Drums: bars(0, 1, DRUMS.big), Bass: bars(0, 4, BASS.drive), Keys: keys, Arpeggio: bars(0, 4, ARP.run), Pad: pad, Lead: bars(0, 8, LEAD.tune) } },
    { name: 'Break', rounds: 2, clips: { Drums: bars(0, 1, DRUMS.half), Bass: bars(0, 4, BASS.still), Pad: pad, Lead: bars(0, 4, LEAD.far) } },
    { name: 'Outro', clips: { Drums: hats, Keys: keys, Pad: pad } },
    { name: 'Jam', clips: { Drums: four, Bass: walk, Keys: keys, Pad: pad } },
  ]);
  const shown = arrangeScenes(grid, SHOW.map(([scene, rounds]) => ({ id: grid.scenes!.find(x => x.name === scene)!.id, rounds })));
  return putTimedChords(shown, 0, Array(19).fill(progression(ROUND.map(c => c.name).join(' '))).flat());
}
