// Matching an instrument to a recorded sound: which of its knobs shape its sound, and the search that turns them, plays a note, and keeps what comes nearer to
// the recording. How a note is played is given to it, so that the rules need no audio. See decision 162.
import { likeness, type Likeness, type SoundPrint } from './analysis/likeness';
import { withoutLines } from './automation';
import { KnobSearch, KnobWalk, type Seeker } from './knobSearch';
import { fromNorm, isToggle, toNorm } from './params';
import { makeClip, songFromPatch, type Song } from './song';
import { defOf } from './subpatch';
import { levels, SubPath } from './subPath';
import type { ModType, ModuleState, ParamDef, Patch } from './types';

/** A knob that shapes the sound: where its module is, and what it is. */
export interface ShapingKnob { at: SubPath; module: string; param: ParamDef }

/** Modules whose knobs decide what is played, or how it is shown, rather than how it sounds. */
const NOT_SOUND: ReadonlySet<ModType> = new Set<ModType>(['keys', 'trackin', 'midicv', 'audio', 'scope', 'spectrum', 'seq', 'seq3', 'seqsw', 'trigs', 'euclid', 'clock', 'div', 'arp', 'turing', 'quant', 'coin', 'logic', 'switch', 'input', 'looper', 'scenes', 'return', 'mult', 'sub', 'sh']);
/** Knobs that tune an instrument or choose between ways of working: the first would put it out of tune, and between the others there is no way that leads nearer. */
const NOT_SHAPE: ReadonlySet<string> = new Set(['freq', 'fine', 'pitch', 'shift', 'oct', 'model', 'mode', 'kind', 'smooth', 'mshape', 'shape1', 'shape2', 'drum', 'ofst']);
/** Of modules with many knobs, those that matter to a single note: each knob more makes the search longer. */
const ONLY: Partial<Record<ModType, readonly string[]>> = {
  plate: ['wet', 'decay'], room: ['wet', 'decay', 'damp'], chorus: ['mix', 'depth', 'rate'], delay: ['mix', 'fb', 'time'], ddl: ['mix', 'fb', 'time'],
  mix8: ['lvl1', 'lvl2', 'lvl3', 'lvl4', 'lvl5', 'lvl6', 'lvl7', 'lvl8'], mix: ['l1', 'l2', 'l3', 'l4'], comp: ['thresh', 'att', 'rel'],
};
/** Knobs that say how much a jack counts, which do nothing while that is not patched: by the knob, the jack. */
const OF_JACK: Partial<Record<ModType, Readonly<Record<string, string>>>> = {
  vco: { fm: 'fm', pwm: 'pw' }, vcf: { cv: 'cutoff', rescv: 'res', drivecv: 'drive' }, svf: { cv: 'cut' }, wave: { fm: 'fm', pcv: 'pos', wcv: 'warp' }, macro: { tcv: 'timbre', fmcv: 'fm', mcv: 'morph' }, fold: { cvamt: 'cv' },
};
/** Modules that only show the sound, left out while notes are tried. */
const SHOWS: ReadonlySet<ModType> = new Set<ModType>(['scope', 'spectrum']);
/** Drums are tuned by a knob that shapes them; the drum kit moves all its drums at once by it. */
const TUNES_ALL: ReadonlySet<ModType> = new Set<ModType>(['kit']);

const shapes = (m: ModuleState, p: ParamDef) => !p.norand && !p.noauto && !isToggle(p) && !NOT_SHAPE.has(p.id) && (ONLY[m.type]?.includes(p.id) ?? true) && !(p.id === 'tune' && TUNES_ALL.has(m.type));

/** Whether a knob belongs to a jack that nothing is patched into. Inside a sub-patch, that jack may be one of its own. */
const idle = (p: Patch, at: SubPath, m: ModuleState, { id }: ParamDef) => { const jack = OF_JACK[m.type]?.[id]; return !!jack && at.isRoot && !p.cables.some(c => c.to.m === m.id && c.to.p === jack); };

/** The knobs of an instrument that shape its sound, also inside its sub-patches. */
export const shapingKnobs = (root: Patch): ShapingKnob[] => levels(root).flatMap(({ patch, path }) => patch.modules.filter(m => !m.bypass && !NOT_SOUND.has(m.type)).flatMap(m => defOf(m).params.filter(p => shapes(m, p) && !idle(patch, path, m, p)).map(param => ({ at: path, module: m.id, param }))));

/** Where a knob stands, 0 to 1. */
export function placeOf(root: Patch, { at, module, param }: ShapingKnob): number {
  const v = at.in(root)?.modules.find(m => m.id === module)?.params[param.id] ?? param.def;
  return Math.min(1, Math.max(0, toNorm(param, v)));
}
/** The instrument with knobs at other places. */
export function withKnobs(root: Patch, knobs: readonly ShapingKnob[], places: readonly number[]): Patch {
  let out = root;
  for (const at of new Set(knobs.map(k => k.at.prefix))) {
    const here = knobs.flatMap((k, i) => (k.at.prefix === at ? [{ k, v: places[i] }] : []));
    out = here[0].k.at.update(out, p => ({ ...p, modules: p.modules.map(m => {
      const own = here.filter(({ k }) => k.module === m.id);
      return own.length ? { ...m, params: { ...m.params, ...Object.fromEntries(own.map(({ k, v }) => [k.param.id, fromNorm(k.param, v)])) } } : m;
    }) }));
  }
  return out;
}

/** The note an instrument is to play: how long its key is held, and for how long it is listened to, in seconds. */
export interface TryNote { pitch: number; vel: number; hold: number; secs: number }

/** The tempo of the song made for a note, at which its beats are half seconds. */
const BEATS = 2;
/** An instrument with a note it is to play. */
export interface PlayedNote { instrument: Patch; note: TryNote }
/** A song that plays some notes at once, each on a track of its own, in their order. */
export function songOfNotes(notes: readonly PlayedNote[]): Song {
  const songs = notes.map(n => songOfNote(n.instrument, n.note));
  return { ...songs[0], tracks: songs.flatMap(s => s.tracks) };
}
/** A song of one track that plays that note at once. */
export function songOfNote(instrument: Patch, { pitch, vel, hold, secs }: TryNote): Song {
  const p = withoutLines(instrument), hidden = new Set(p.modules.filter(m => SHOWS.has(m.type) && !p.cables.some(c => c.from.m === m.id)).map(m => m.id));
  const plain = songFromPatch({ ...p, modules: p.modules.filter(m => !hidden.has(m.id)), cables: p.cables.filter(c => !hidden.has(c.to.m)) });
  return { ...plain, bpm: BEATS * 60, tracks: [{ ...plain.tracks[0], clips: [makeClip(0, secs * BEATS, [{ pitch, start: 0, length: hold * BEATS, vel }])] }] };
}

/** Plays notes of one length, each by itself, and gives what is compared of them in their order; null where nothing sounds. */
export type PlayNotes = (notes: readonly PlayedNote[]) => Promise<readonly (SoundPrint | null)[]>;

/** An instrument to begin with. */
export interface MatchStart { name: string; patch: Patch }
/** What is searched for. to: the sound to come near to; starts: the first of them is always looked at closer; tries: about how many notes are played at most; only: which knobs may be turned, all if left out. */
export interface MatchTask { to: SoundPrint; pitch: number; starts: readonly MatchStart[]; tries: number; only?(k: ShapingKnob): boolean }
/** What came of it. from: the start it grew from; before: how near that was untouched; turned: how many knobs stand elsewhere. */
export interface Match { from: MatchStart; patch: Patch; before: Likeness; now: Likeness; turned: ShapingKnob[]; note: TryNote; tries: number }

/** Whether an instrument is still the one it was, though perhaps changed: one put in its place has modules of its own. */
export const sameInstrument = (was: Patch, now: Patch) => was === now || !now.modules.length || now.modules.some(m => was.modules.some(x => x.id === m.id));
/** What was found, on the instrument as it is now: only the knobs that were turned, so that whatever changed while it was searched stays. Undefined if a module with one of them is gone. */
export function matchedOnto(now: Patch, { from, patch, turned }: Pick<Match, 'from' | 'patch' | 'turned'>): Patch | undefined {
  if (now === from.patch) return patch;
  if (turned.some(k => !k.at.in(now)?.modules.some(m => m.id === k.module))) return undefined;
  return withKnobs(now, turned, turned.map(k => placeOf(patch, k)));
}

/** How the work goes on. */
export interface MatchWork {
  play: PlayNotes;
  /** How many notes are played in one go at most, and how many such goes run side by side, 1 if left out. */
  together: number;
  beside?: number;
  /** Told how much is done, 0 to 1, and the best so far. */
  progress?(done: number, best: Likeness): void;
  /** How much of the time for searching has gone, 0 to 1: at 1 it only tidies up what it found. */
  spent?(): number;
  /** Whether to stop at once: the best so far is given then. */
  stopped?(): boolean;
  rnd?(): number;
}

/** Something without a sound is this far off, in dB. */
const SILENT = 60;
/** How many instruments are looked at closer, by turning each of their knobs once; how many of those are searched on from; and the share of the tries left that chooses between these. How one sounds untouched tells little of what it can do. */
const CLOSER = 8, KEPT = 3, CHOOSING = 0.4;
/** With more instruments than this, each plays its first note with one length only. */
const MANY = 6;
/** Of what is left for the best of them, the share that goes before its knobs are looked at again; and when it is near enough to stop, in dB. */
const FIRST = 0.5, NEAR = 0.3;
/** The most knobs turned at once. */
const MOST_KNOBS = 10;
/** A knob counts if it moves the sound by this much, in dB, and goes back where it was if that costs no more than the second. */
const COUNTS = 0.1, BACK = 0.12;
/** How many tries for each knob they are turned one by one, and how far the clouds of tries go around the best found then. */
const WALK = 10, SPREAD = 0.1;
/** The shortest and the longest a key is held, in seconds. */
const SHORTEST = 0.04, LONGEST = 2;
const VEL = 0.8;

/** One instrument on its way, patch being how it stands: the knobs of it that count, with how long the key is held as the last place. */
interface Way { start: MatchStart; patch: Patch; knobs: ShapingKnob[]; at: number[]; off: number }

/** The search of one task. */
class Matcher {
  private tries = 0;
  private best?: Likeness;
  private readonly secs: number;
  /** From the shortest to the longest a key may have been held for this sound. */
  private readonly holds: { from: number; to: number };

  constructor(private readonly task: MatchTask, private readonly work: MatchWork) {
    const heard = Math.min(LONGEST, Math.max(0.15, task.to.secs));
    // A little more than was heard, so that one that rings on is told from one that stops
    this.secs = heard + (task.to.ended ? 0.25 : 0);
    // One that was cut off was held all along
    this.holds = { from: task.to.ended ? SHORTEST : heard, to: heard };
  }

  private hold(place: number) { return this.holds.from * (this.holds.to / this.holds.from) ** place; }
  private note(at: readonly number[]): TryNote { return { pitch: this.task.pitch, vel: VEL, hold: this.hold(at[at.length - 1]), secs: this.secs }; }
  private readonly rnd = this.work.rnd ?? Math.random;
  /** How much of the search is done, by its tries or its time, whichever is further. */
  private get share() { return Math.min(1, Math.max(this.tries / this.task.tries, this.work.spent?.() ?? 0)); }
  private get over() { return !!this.work.stopped?.() || this.share >= 1; }

  /** How far off some places of the knobs are, a few at a time. Those not tried any more are as far off as silence. */
  private far(way: Pick<Way, 'patch' | 'knobs'>, places: readonly (readonly number[])[]): Promise<number[]> {
    return this.farOf(places.map(at => ({ instrument: withKnobs(way.patch, way.knobs, at), note: this.note(at) })));
  }
  /** The same for notes on any instruments. */
  private async farOf(notes: readonly PlayedNote[]): Promise<number[]> {
    const { together, beside = 1, play, stopped, progress } = this.work, out = notes.map(() => SILENT);
    let next = 0;
    const goes = async () => {
      for (let from = (next += together) - together; from < notes.length && !stopped?.(); from = (next += together) - together) {
        const some = notes.slice(from, from + together), prints = await play(some).catch(() => []);
        this.tries += some.length;
        prints.forEach((print, i) => {
          if (!print) return;
          const found = likeness(this.task.to, print);
          out[from + i] = found.apart;
          if (!this.best || found.apart < this.best.apart) this.best = found;
        });
        if (this.best) progress?.(this.share, this.best);
      }
    };
    await Promise.all(Array.from({ length: Math.min(beside, Math.ceil(notes.length / together)) }, goes));
    return out;
  }

  /** The instrument as it stands, with the knobs that count in it now, found by turning each of them alone: behind one that is shut, others seem to do nothing. */
  private async onFrom(way: Way): Promise<Way> {
    const { off } = way, held = way.at[way.at.length - 1], patch = withKnobs(way.patch, way.knobs, way.at), all = this.knobs(patch), at = [...all.map(k => placeOf(patch, k)), held];
    // Half its travel away, on the side with room for it
    const away = (x: number) => (x < 0.5 ? x + 0.5 : x - 0.5), offs = await this.far({ patch, knobs: all }, all.map((_, i) => at.map((x, k) => (k === i ? away(x) : x)))), counts = offs.map(o => Math.min(SILENT / 2, Math.abs(o - off)));
    const keep = counts.map((_, i) => i).filter(i => counts[i] > COUNTS).sort((a, b) => counts[b] - counts[a]).slice(0, MOST_KNOBS).sort((a, b) => a - b);
    // It goes on from the best of these, or from those that helped taken together, if either is nearer than where it stood
    const helped = offs.map((o, i) => i).filter(i => offs[i] < off).sort((a, b) => offs[a] - offs[b]), turned = (which: readonly number[]) => [...keep.map(i => (which.includes(i) ? away(at[i]) : at[i])), held];
    const out: Way = { start: way.start, patch, knobs: keep.map(i => all[i]), at: turned([]), off };
    if (!helped.length) return out;
    const few = helped.slice(0, 2), all2 = [few, helped].filter(x => x.length > 1).map(turned), offs2 = await this.far(out, all2);
    return [{ at: turned(helped.slice(0, 1)), off: offs[helped[0]] }, ...all2.map((x, i) => ({ at: x, off: offs2[i] }))].reduce<Way>((best, x) => (x.off < best.off ? { ...best, ...x } : best), out);
  }

  private knobs(p: Patch) { const { only } = this.task, all = shapingKnobs(p); return only ? all.filter(only) : all; }
  private walk(way: Way) { return new KnobWalk(way.at, way.off, this.rnd); }
  /** Searches on from a place, for some tries. */
  private async search(way: Way, search: Seeker, until: number): Promise<Way> {
    while (!this.over && this.tries < until && !search.settled) search.tell(await this.far(way, search.ask()));
    return { ...way, at: [...search.best.at], off: search.best.off };
  }

  /** Puts back what need not have been turned: the fewer knobs moved, the more is left of the instrument chosen. */
  private async tidied(way: Way): Promise<Way> {
    const patch = withKnobs(way.patch, way.knobs, way.at), all = shapingKnobs(patch), own = all.map(k => placeOf(way.start.patch, k));
    let out: Way = { ...way, patch, knobs: all, at: [...all.map(k => placeOf(patch, k)), way.at[way.at.length - 1]] };
    const { at: found } = out, order = own.map((_, i) => i).sort((a, b) => Math.abs(own[a] - found[a]) - Math.abs(own[b] - found[b]));
    for (const i of order) {
      if (this.work.stopped?.()) break;
      if (Math.abs(own[i] - out.at[i]) < 1e-6) continue;
      const at = out.at.map((x, k) => (k === i ? own[i] : x)), [off] = await this.far(out, [at]);
      if (off <= way.off + BACK) out = { ...out, at, off: Math.min(off, out.off) };
    }
    return out;
  }

  async run(): Promise<Match | null> {
    const { starts, tries } = this.task, holds = this.holds.from === this.holds.to ? [1] : starts.length > MANY ? [0.75] : [0.35, 0.65, 0.95];
    const first: Way[] = [];
    // As many instruments in a go as keep all that can be played at a time busy
    const at = Math.max(1, Math.ceil((this.work.together * (this.work.beside ?? 1)) / holds.length));
    for (let i = 0; i < starts.length && !this.over; i += at) {
      const some = starts.slice(i, i + at), all = await this.farOf(some.flatMap(s => holds.map(h => ({ instrument: s.patch, note: this.note([h]) }))));
      some.forEach((start, n) => {
        const offs = all.slice(n * holds.length, (n + 1) * holds.length), k = offs.indexOf(Math.min(...offs));
        if (offs[k] < SILENT) first.push({ start, patch: start.patch, knobs: [], at: [holds[k]], off: offs[k] });
      });
    }
    if (!first.length || !this.best) return null;
    first.sort((a, b) => a.off - b.off);
    let ways: Way[] = [];
    for (const w of first.filter((w, i) => i < CLOSER || w.start === starts[0])) if (!this.over) ways.push(await this.onFrom(w));
    ways = ways.filter(w => w.knobs.length).sort((a, b) => a.off - b.off).slice(0, KEPT);
    const spent = this.tries, left = tries - spent;
    if (ways.length > 1) for (const [i, w] of ways.entries()) ways[i] = await this.search(w, this.walk(w), spent + left * (CHOOSING / ways.length) * (i + 1));
    ways.sort((a, b) => a.off - b.off);
    let way = ways[0] ?? first[0];
    for (let round = 0; ways.length && !this.over && way.off > NEAR; round++) {
      // Begun again from the best place, with the knobs that count there, it may find a way out of a corner
      if (round || ways.length > 1) way = await this.onFrom(way);
      way = await this.search(way, this.walk(way), this.tries + WALK * way.at.length);
      way = await this.search(way, new KnobSearch(way.at, way.off, SPREAD, this.rnd), this.tries + Math.max(70, (tries - this.tries) * FIRST));
    }
    const before = first.find(w => w.start === way.start)!;
    way = await this.tidied(way);
    const patch = withKnobs(way.patch, way.knobs, way.at), note = this.note(way.at);
    const [now, was] = (await this.work.play([{ instrument: patch, note }, { instrument: way.start.patch, note: this.note(before.at) }])).map(print => print && likeness(this.task.to, print));
    return now && was && { from: way.start, patch, before: was, now, turned: shapingKnobs(patch).filter(k => Math.abs(placeOf(way.start.patch, k) - placeOf(patch, k)) > 1e-6), note, tries: this.tries };
  }
}

/** Looks for the settings that bring one of the instruments nearest to a sound; null if none of them makes a sound with that note. */
export const matched = (task: MatchTask, work: MatchWork): Promise<Match | null> => new Matcher(task, work).run();
