// The assistant's operation for laying out a drum kit for the hand (part of edit_song): which drums have a row in the drum editor, and which pads of a
// MIDI controller play them. The rules are in core/drumLayout.ts and core/padMap.ts. It changes nothing that sounds.
import { countHits, withShownDrums } from '../drumLayout';
import { GM_DRUM_NAMES } from '../generalMidi';
import { layOnPads, withPads, type Pads } from '../padMap';
import { ALL_DRUMS, drumName } from '../rollRows';
import { allClips } from '../slots';
import { trackName, updateInstrument, type Song, type Track } from '../song';
import { playsDrums } from '../songPlayback';
import type { DrumLayout } from '../types';
import { Fields } from './opFields';
import { ToolInputError, trackIn } from './toolInput';

/** The names of these operations. */
export const DRUM_OPS = ['drumLayout'] as const;
/** Whether an operation is one of them. */
export const isDrumOp = (op: string): op is typeof DRUM_OPS[number] => (DRUM_OPS as readonly string[]).includes(op);

/** The most pads a controller is taken to have here. */
const MOST_PADS = 64;
/** How many pads “shown” lays out: two banks of eight, or four of four. */
const USUAL_PADS = 16;

/** A drum as Claude names it: by its name, or as a pitch. */
export function drumOf(x: unknown, pitchOf: (x: unknown) => number | undefined): number {
  const named = typeof x === 'string' ? GM_DRUM_NAMES.findIndex(n => n.toLowerCase() === x.trim().toLowerCase()) : -1;
  const drum = named >= 0 ? ALL_DRUMS[named] : pitchOf(x);
  if (drum === undefined) throw new ToolInputError(`“${String(x)}” is not a drum. Give its General MIDI name, such as “Closed Hi-Hat”, or its pitch, such as 42.`);
  return drum;
}

/** The drums to give rows, or undefined for the usual ones. */
function rowsOf(t: Track, show: unknown, pitchOf: (x: unknown) => number | undefined): number[] | undefined {
  if (show === 'usual') return undefined;
  if (show === 'all') return [...ALL_DRUMS];
  if (show === 'used') {
    const used = [...countHits(allClips(t).flatMap(c => c.notes)).keys()];
    if (!used.length) throw new ToolInputError(`“${trackName(t)}” has no hits yet, so none of its drums is used. Name the drums to show.`);
    return used;
  }
  if (!Array.isArray(show) || !show.length) throw new ToolInputError('“show” must be a list of at least one drum, or "usual", "used" or "all".');
  return show.map(x => drumOf(x, pitchOf));
}

/** What the pads play after it, or undefined for what they send. shown: the drums chosen to have rows. */
function padsAfter(was: Pads | undefined, pads: unknown, shown: readonly number[] | undefined, pitchOf: (x: unknown) => number | undefined): Pads | undefined {
  if (pads === 'asSent') return undefined;
  if (pads === 'shown') {
    if (!shown) throw new ToolInputError('No drums are chosen to have rows, so “shown” names none for the pads. Give “show” too.');
    return layOnPads(shown, USUAL_PADS);
  }
  if (!Array.isArray(pads) || !pads.length) throw new ToolInputError('“pads” must be a list of {pad, drum}, or "shown" or "asSent".');
  return { ...was, ...Object.fromEntries(pads.map((x, i) => {
    const f = new Fields((x && typeof x === 'object' ? x : {}) as Record<string, unknown>, `drumLayout, pad ${i + 1} of the list`);
    const place = f.whole('pad', 1, MOST_PADS) - 1, drum = f.raw('drum');
    f.done();
    return [place, drum === 'none' ? null : drumOf(drum, pitchOf)];
  })) };
}

/** Applies drumLayout: the song after it, and what was done in the user's words. */
export function applyDrumOp(s: Song, f: Fields, pitchOf: (x: unknown) => number | undefined): { song: Song; text: string; track: string } {
  const t = trackIn(s, f.str('track')), name = `“${trackName(t)}”`, said: string[] = [];
  if (!playsDrums(t.instrument)) throw new ToolInputError(`${name} plays no drums, so it has no drum editor and no pads.`);
  if (!f.has('show') && !f.has('pads')) throw new ToolInputError('drumLayout needs “show”, “pads” or both.');
  let song = s;
  if (f.has('show')) {
    const rows = rowsOf(t, f.raw('show'), pitchOf);
    song = updateInstrument(song, t.id, p => withShownDrums(p, rows));
    said.push(rows ? `rows for ${new Set(rows).size === 1 ? '1 drum' : `${new Set(rows).size} drums`}` : 'rows for the usual drums');
  }
  if (f.has('pads')) {
    const pads = f.raw('pads');
    song = updateInstrument(song, t.id, p => withPads(p, padsAfter(p.drums?.pads, pads, p.drums?.shown, pitchOf)));
    said.push(pads === 'asSent' ? 'pads as they send' : pads === 'shown' ? 'the drums shown on the pads' : 'other drums on the pads');
  }
  return { song, text: `Laid out the drums of ${name}: ${said.join(', ')}`, track: t.id };
}

/** The layout of a drum kit as the assistant is told of it. */
export const layoutText = ({ shown, pads }: DrumLayout) => ({
  ...(shown ? { rowsOnlyFor: shown.map(d => `${drumName(d)} (${d})`) } : {}),
  ...(pads ? { pads: Object.fromEntries(Object.entries(pads).map(([place, d]) => [Number(place) + 1, d === null ? 'none' : `${drumName(d)} (${d})`])) } : {}),
});
