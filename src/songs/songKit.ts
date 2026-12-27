// Building blocks for writing the example songs: a short notation for notes, clips, and tracks that play the example
// instruments.
import { withLine, type Line } from '../core/automation';
import { sanitizeFollow, type FollowWay } from '../core/chordFollow';
import { parseChord, transposeChord, type Chord } from '../core/chords';
import { putTimedChords, type TimedChord } from '../core/chordTrack';
import { CABLE_COLORS } from '../core/cableColors';
import { usualDuck } from '../core/ducking';
import { withInfo } from '../core/instrumentInfo';
import type { LyricLine } from '../core/lyrics';
import { addLyrics, renameLyrics, showLyrics } from '../core/lyricSets';
import { addScene, changeScene, putSlot } from '../core/launchGrid';
import { buildPatch, makeModule, uid } from '../core/patch';
import { lastBarEnd, makeClip, type Clip, type Note, type Song, type TempoChange, type Track } from '../core/song';
import type { Swing } from '../core/swing';
import type { Cable, ModType, Patch } from '../core/types';
import type { SongKey } from '../core/scales';
import { sectionsFrom } from '../core/sections';
import { PRESETS } from '../presets';
import { readWires, type M } from '../presetKit';

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const VEL = 0.8;
/** Notes start at whole parts of a beat, so many to one, for thirds of a beat to add up to whole ones. */
const FINE = 960;

/** The MIDI number of a note such as "F#4"; C4 is 60. */
function pitchOf(name: string): number {
  const [, note, octave] = /^([A-G]#?)(\d)$/.exec(name) ?? [];
  if (!note) throw new Error(`Not a note: ${name}`);
  return NAMES.indexOf(note) + 12 * (+octave + 1);
}

/** A length as written: a number of beats, or a fraction such as 1:3. */
const beats = (text: string) => { const [a, b = 1] = text.split(':').map(Number); return a / b; };

/**
 * Notes written one after another, such as "1/ C4 E4 0.5/ - C4+E4+G4". A number and a slash set how many beats
 * those after it last (1:3/ is a third of a beat); "-" is a rest, and "+" joins the notes of a chord. "60%" sets how hard those
 * after it are played, and "|" goes back to the start for another voice.
 */
export function melody(text: string): Note[] {
  const out: Note[] = [];
  let start = 0, length = 1, vel = VEL;
  for (const word of text.trim().split(/\s+/)) {
    if (word.endsWith('/')) { length = beats(word.slice(0, -1)); continue; }
    if (word.endsWith('%')) { vel = +word.slice(0, -1) / 100; continue; }
    if (word === '|') { start = 0; length = 1; vel = VEL; continue; }
    if (word !== '-') for (const name of word.split('+')) out.push({ pitch: pitchOf(name), start, length, vel });
    start = Math.round((start + length) * FINE) / FINE;
  }
  return out;
}

/** A clip from one bar to another, counted from 0. every: repeats its first so many bars until the end. beatsPerBar: of the song. */
export function bars(from: number, to: number, notes: readonly Note[], every?: number, beatsPerBar = 4): Clip {
  const clip = makeClip(from * beatsPerBar, (to - from) * beatsPerBar, notes.map(n => ({ ...n })));
  return every ? { ...clip, loop: every * beatsPerBar } : clip;
}

/** The chord of a name such as "Am7". */
function chordOf(name: string): Chord {
  const chord = parseChord(name);
  if (!chord) throw new Error(`Not a chord: ${name}`);
  return chord;
}

/**
 * Chords one after another, such as "Am7 F 2/ G E7". A number and a slash set how many beats those after it last, as in melody;
 * length: until then. up: moves them by some semitones.
 */
export function progression(text: string, up = 0, length = 4): { chord: Chord; length: number }[] {
  const out: { chord: Chord; length: number }[] = [];
  for (const word of text.trim().split(/\s+/)) {
    if (word.endsWith('/')) length = beats(word.slice(0, -1));
    else out.push({ chord: transposeChord(chordOf(word), up), length });
  }
  return out;
}

/**
 * A clip that follows the chords of the song in a way. over: the chords its notes were written over, as in progression, such as "Am7".
 * key: the one they were written in, for a clip that is also heard in another.
 */
export function following(clip: Clip, way: FollowWay, over: string, key?: SongKey): Clip {
  let beat = 0;
  const chords = progression(over).map(({ chord, length }) => { const at = beat; beat += length; return { ...chord, beat: at }; });
  return { ...clip, follow: sanitizeFollow({ way, over: chords, key }) };
}

/** A clip that is heard at several beats, as linked clips (see core/clipLinks.ts): change one, and all change. */
export function linked(clip: Clip, starts: readonly number[]): Clip[] {
  const link = uid('link');
  return starts.map(start => ({ ...clip, id: uid('clip'), start, link }));
}

/** Notes moved up or down by some semitones. */
export const moved = (notes: readonly Note[], semitones: number): Note[] => notes.map(n => ({ ...n, pitch: n.pitch + semitones }));

/** Notes played ever harder or softer, from one velocity at the start to another at the end. */
export function swell(notes: readonly Note[], from: number, to = from): Note[] {
  const last = Math.max(...notes.map(n => n.start)) || 1;
  return notes.map(n => ({ ...n, vel: from + (to - from) * n.start / last }));
}

/** Notes let go early, to a share of their length: detached, as short bows or plucked strings. */
export const detached = (notes: readonly Note[], share: number): Note[] => notes.map(n => ({ ...n, length: n.length * share }));

/** Only the highest of the notes that sound together, each until the next: a melody for an instrument with one voice. */
export function topLine(notes: readonly Note[]): Note[] {
  const sorted = [...notes].sort((a, b) => a.start - b.start || b.pitch - a.pitch);
  const starts = sorted.filter((n, i) => n.start !== sorted[i - 1]?.start);
  return starts.map((n, i) => ({ ...n, length: Math.min(n.length, (starts[i + 1]?.start ?? Infinity) - n.start) }));
}

/** A long part of a published score: its phrases as text, and the bar where each is played with the phrase's number. Made by tools/midiToScore.ts. */
export interface Score { phrases: readonly string[]; order: readonly (readonly [bar: number, phrase: number])[] }

/** Of a note repeated at once, the share that sounds, so that the second is heard as a new note. */
const REPEATED = 0.8;

/** A score's clips, one for each phrase. beatsPerBar: of the song; change: what is done to the notes of each. */
export function scoreClips(score: Score, beatsPerBar: number, change: (notes: Note[]) => Note[] = n => n): Clip[] {
  const phrases = score.phrases.map(text => {
    const notes = change(melody(text));
    const parted = notes.map(n => (notes.some(x => x.pitch === n.pitch && Math.abs(x.start - n.start - n.length) < 1e-3) ? { ...n, length: n.length * REPEATED } : n));
    return { notes: parted, length: Math.ceil(Math.max(...parted.map(n => n.start + n.length)) / beatsPerBar - 1e-3) * beatsPerBar };
  });
  return score.order.map(([bar, i]) => makeClip(bar * beatsPerBar, phrases[i].length, phrases[i].notes.map(n => ({ ...n }))));
}

/**
 * A clip that holds a note throughout: the way to switch a gated sequencer on (see the gated instruments in the
 * songs). It is a new note in every bar, as playing from the middle of a note does not sound it.
 */
export const hold = (from: number, to: number): Clip => bars(from, to, melody('4/ C4'), 1);

/** An example instrument. credit: whom the notes it plays in the song are from, added to its description. */
export function example(name: string, credit?: string): Patch {
  const p = PRESETS.find(x => x.name === name);
  if (!p) throw new Error(`No example instrument called ${name}`);
  return withInfo(p.patch, { name: p.name, desc: credit ? `${p.desc}\n\n${credit}` : p.desc, category: p.category, gm: p.gm });
}

/** An instrument with more modules, and with cables written as for a preset. A new cable takes the place of one that went into the same jack. */
export function extended(p: Patch, mods: readonly M[], wires: string): Patch {
  const { modules, cables } = buildPatch(mods.map(([id, type, params]) => makeModule(type, id, params)), readWires(wires));
  const taken = (c: Cable) => cables.some(x => x.to.m === c.to.m && x.to.p === c.to.p);
  return { ...p, modules: [...p.modules, ...modules], cables: [...p.cables.filter(c => !taken(c)), ...cables.map(c => ({ ...c, id: uid('c') }))] };
}

/** The longest a player's notes ring after they end, as the R knob of ADSR in seconds. */
const LONG_RING = 0.6;
/** The jack of KEYS for one voice in place of each for several. */
const ONE_VOICE: Record<string, string> = { pv: 'voct', pg: 'gate', pvel: 'vel' };

/**
 * An example instrument for an orchestra, where so many play at once that each must be light on the processor. Its oscilloscope is
 * bypassed, and so is its reverb, as the song's shared hall serves them all (makeSong's hall), and a sound that rings long is cut shorter.
 * solo: it plays one voice, for a part with a single line, which takes a third of the work. credit: as in example.
 */
export function player(name: string, { solo = false, credit }: { solo?: boolean; credit?: string } = {}): Patch {
  const p = example(name, credit), idle = new Set<ModType>(['scope', 'plate']), keys = p.modules.find(m => m.type === 'keys')?.id;
  return {
    ...p,
    modules: p.modules.map(m => {
      if (idle.has(m.type)) return { ...m, bypass: true };
      return m.type === 'adsr' && m.params.r > LONG_RING ? { ...m, params: { ...m.params, r: LONG_RING } } : m;
    }),
    cables: solo ? p.cables.map(c => (c.from.m === keys && ONE_VOICE[c.from.p] ? { ...c, from: { ...c.from, p: ONE_VOICE[c.from.p] } } : c)) : p.cables,
  };
}

/** What a song's track is written as. */
interface TrackSpec { name: string; instrument: Patch; clips: Clip[]; vol?: number; pan?: number;
  /** How much it sends to the song's shared hall, when the song has one: the song's own level unless given. */
  hall?: number;
  /** Knobs that follow a line, by "module.knob", with points in bars. */
  lines?: Record<string, Line>;
  /** A line for its volume, with points in bars. */
  volume?: Line;
  /** The name of the track it ducks under, how much, in dB, and how long it takes to come back, in seconds, if not as usual. */
  duck?: { under: string; depth: number; release?: number };
}

/** An instrument with lines for its knobs, from points in bars. */
const automated = (p: Patch, lines: Record<string, Line>, beatOf: (bar: number) => number) => Object.entries(lines).reduce((q, [knob, points]) => {
  const [module, param] = knob.split('.');
  return withLine(q, module, param, points.map(([bar, value]) => [beatOf(bar), value]));
}, p);

/**
 * A line of lyrics, written with | before each further syllable of a word, such as "A|las, my love". at: the beat they are counted from; beats:
 * when each syllable is sung after it, which may be before it for an upbeat.
 */
export function sungLine(at: number, beats: readonly number[], written: string): LyricLine {
  const parts = written.split(/(?<=\s)|\|/);
  if (parts.length !== beats.length) throw new Error(`${parts.length} syllables for ${beats.length} beats: ${written}`);
  let length = 0;
  return { text: parts.join(''), beat: at + beats[0], words: parts.map((p, i) => { const word = [length, beats[i] - beats[0]] as const; length += p.length; return word; }) };
}

/** The parts of a song: names, each with the bar where it starts, counted from 0. */
type Parts = readonly (readonly [name: string, bar: number])[];

/** Changes of the bar length along a song: the bar where each starts, counted from 0, and the beats in a bar from there. */
type Meters = readonly (readonly [bar: number, beatsPerBar: number])[];

/** The beat where a bar of a song starts, counted from 0, for a song whose bars change their length: each bar is counted by those before it. */
export function barStarts(meters: Meters, beatsPerBar = 4): (bar: number) => number {
  return bar => {
    let beat = 0, from = 0, length = beatsPerBar;
    for (const [at, next] of meters) { if (at >= bar) break; beat += (at - from) * length; from = at; length = next; }
    return beat + (bar - from) * length;
  };
}

/** A scene of a song's grid of clips to launch: a clip from bar 0 for each track that plays in it, by the track's name. rounds: after so many it goes on to the next. */
interface SceneSpec { name: string; rounds?: number; clips: Record<string, Clip> }

/** A song with scenes in its grid. A clip given to several scenes is linked in them. */
export function withScenes(song: Song, scenes: readonly SceneSpec[]): Song {
  const all = scenes.flatMap(x => Object.values(x.clips)), links = new Map(all.filter((c, i) => all.indexOf(c) !== i).map(c => [c, uid('link')]));
  return scenes.reduce((s, { name, rounds, clips }) => {
    const id = uid('scene'), made = changeScene(addScene(s, name, undefined, id), id, { rounds });
    return Object.entries(clips).reduce((x, [track, clip]) => {
      const t = x.tracks.find(y => y.name === track), link = links.get(clip);
      if (!t) throw new Error(`No track called ${track}`);
      return putSlot(x, t.id, id, { ...clip, id: uid('clip'), ...(link ? { link } : {}) });
    }, made);
  }, song);
}

/** A song with several lyrics by their names, the first showing. */
const withNamedLyrics = (song: Song, all: Readonly<Record<string, LyricLine[]>>): Song => {
  const [[first, lines], ...others] = Object.entries(all), named = others.reduce<Song>((s, [name, more]) => addLyrics(s, name, more), { ...song, lyrics: lines });
  return renameLyrics(showLyrics(named, 0), first);
};

/** The example instrument of an effect track that the tracks of a song with a hall share. */
const HALL = 'Shared hall';

/**
 * A song, its tracks coloured in turn. It is in 4/4 at one tempo unless told otherwise.
 * key, swing: the song's. meters, keys: where its bars change their length, and its key, each with the bar it starts at, counted from 0.
 * chords: the song's from its start, as text or made by progression, one to a bar unless told otherwise.
 * lyrics: its words, made by sungLine; or several by their names, such as languages, of which the first shows.
 * sections: its parts, each a name with the bar it starts at, counted from 0; the last goes on to the end. Names that repeat are numbered.
 * vol: its master volume, with which the example songs are about as loud as each other (see docs/recipes.md).
 * hall: the level at which every track sends to a shared hall, an effect track added last (see core/sends.ts); none without it.
 */
export function makeSong(name: string, bpm: number, tracks: TrackSpec[],
  { beatsPerBar = 4, vol = 1, tempos, hall, key, meters = [], keys = [], chords, swing, sections = [], lyrics }: { lyrics?: LyricLine[] | Readonly<Record<string, LyricLine[]>>; beatsPerBar?: number; vol?: number; meters?: Meters; keys?: readonly (readonly [bar: number, key: SongKey])[]; tempos?: TempoChange[]; hall?: number; key?: SongKey; chords?: string | readonly TimedChord[]; swing?: Swing; sections?: Parts } = {}): Song {
  const room: Track | undefined = hall === undefined ? undefined
    : { id: uid('track'), name: 'Hall', color: CABLE_COLORS[tracks.length % CABLE_COLORS.length], instrument: example(HALL), clips: [], vol: 1, pan: 0 };
  const beatOf = barStarts(meters, beatsPerBar);
  const song: Song = {
    name, bpm, beatsPerBar, ...(vol !== 1 ? { vol } : {}), ...(meters.length ? { meters: meters.map(([bar, length]) => ({ beat: beatOf(bar), beatsPerBar: length })) } : {}),
    ...(keys.length ? { keys: keys.map(([bar, k]) => ({ ...k, beat: beatOf(bar) })) } : {}), ...(key ? { key } : {}), ...(swing ? { swing } : {}), ...(tempos ? { tempos } : {}),
    tracks: [
      ...tracks.map(({ vol = 1, pan = 0, lines = {}, volume, hall: send = hall, duck: _duck, ...t }, i): Track => ({
        id: uid('track'), color: CABLE_COLORS[i % CABLE_COLORS.length], ...t, instrument: automated(t.instrument, lines, beatOf), vol, pan,
        ...(volume ? { auto: { vol: volume.map(([bar, value]) => [beatOf(bar), value]) } } : {}),
        ...(room && send ? { sends: { [room.id]: send } } : {}),
      })),
      ...(room ? [room] : []),
    ],
  };
  // Once every track has its id
  for (const { name: ducks, duck } of tracks) {
    if (!duck) continue;
    const { under, ...how } = duck, by = song.tracks.find(t => t.name === under);
    if (!by) throw new Error(`No track to duck under: ${under}`);
    song.tracks = song.tracks.map(t => (t.name === ducks ? { ...t, duck: { ...usualDuck(by), ...how } } : t));
  }
  const parts = sectionsFrom(sections.map(([title, bar]) => ({ name: title, start: beatOf(bar) })), lastBarEnd(song) ?? 0);
  if (parts.length) song.sections = parts;
  const sung = Array.isArray(lyrics) ? { ...song, lyrics } : lyrics ? withNamedLyrics(song, lyrics) : song;
  return chords ? putTimedChords(sung, 0, typeof chords === 'string' ? progression(chords, 0, beatsPerBar) : chords) : sung;
}
