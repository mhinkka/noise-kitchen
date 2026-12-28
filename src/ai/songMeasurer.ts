// Measures the song for the assistant (core/ai/measureTool.ts): renders the bars chosen, the whole and its tracks at once, reads their levels,
// and times the sound. It takes as few audio contexts as it can: with two for each track, iPads closed the page (decision 187). It gives up on what is left when it has taken long, as claude.ai lets a tool run for 150
// seconds at most, and stops with the answer. See decision 71.
import { barEarlier } from '../core/bars';
import { HEAVY, measuredText, measurePlan, barsText, playsIn, type Measured, type Reading, type Stretch } from '../core/ai/measureTool';
import { ToolInputError } from '../core/ai/toolInput';
import { enginePatch } from '../core/bypass';
import { frozenPart, isFrozen } from '../core/freeze';
import { isOn } from '../core/groups';
import { isEffectTrack } from '../core/sends';
import { dbOf } from '../core/levels';
import { loudnessOf, peakOf, toneOf } from '../core/loudness';
import { LIMITER_LIFT } from '../core/mastering';
import { songEnginePatch, trackName, type Song } from '../core/song';
import { heardAlone, heardTracks } from '../core/songShare';
import type { Sound } from '../core/sound';
import { secondsBetween } from '../core/songTime';
import type { Patch } from '../core/types';
import type { ToolOutcome } from '../core/ai/toolOutcome';

/** What does the work (Strategy), so that tests need no audio. */
export interface MeasureParts {
  /** The most tracks that render takes at once. */
  readonly most: number;
  /** Renders a song between two beats, before the limiter: the whole, and then these tracks as they go into it. Rejects once `cancelled` says so. */
  render(s: Song, at: Stretch, tracks: readonly string[], cancelled: () => boolean): Promise<Sound[]>;
  /** How long a patch takes to compute, as a share of real time, with every voice sounding. steady: timed twice, for a surer figure. */
  load(p: Patch, steady: boolean): Promise<number>;
  /** The same for parts of a patch, each by itself. */
  loads(whole: Patch, parts: readonly Patch[]): Promise<number[]>;
  now(): number;
}

/** How long the measuring may take before it leaves the rest out, in ms; the whole song alone may take as long as one render lasts at most. */
const LONG = 60_000, TOO_LONG = 110_000;
/** The most tracks told as the heaviest. */
const HEAVIEST = 3;

/** Renders a stretch of a song and some of its tracks, from a bar before it, so that what rings on from there counts. */
async function trueSounds(render: MeasureParts['render'], s: Song, { from, to }: Stretch, tracks: readonly string[], cancelled: () => boolean): Promise<Sound[]> {
  const early = barEarlier(s, from);
  return (await render(s, { from: early, to }, tracks, cancelled)).map(({ channels, rate }) => ({ rate, channels: channels.map(c => c.subarray(Math.round(secondsBetween(s, early, from) * rate))) }));
}

/** The sound of a stretch of a song as loud as it is heard, had the limiter nothing to hold back. */
export async function trueSound(render: MeasureParts['render'], s: Song, at: Stretch, cancelled: () => boolean): Promise<Sound> {
  const [{ channels, rate }] = await trueSounds(render, s, at, [], cancelled);
  return { rate, channels: channels.map(c => c.map(v => v * LIMITER_LIFT)) };
}

/** The levels of a sound rendered before the limiter, as they are heard. */
const readingOf = ({ channels, rate }: Sound): Reading => ({ loudness: loudnessOf(channels, rate) + dbOf(LIMITER_LIFT), peak: peakOf(channels) * LIMITER_LIFT, tone: toneOf(channels, rate) });

/** Measures songs, one tool call at a time. */
export class SongMeasurer {
  constructor(private readonly parts: MeasureParts) {}

  /** Runs the tool. Its chip says which bars were measured. */
  async run(s: Song, input: unknown, signal: AbortSignal): Promise<ToolOutcome> {
    const began = this.parts.now(), spent = () => this.parts.now() - began;
    try {
      const plan = measurePlan(s, input), heard = heardTracks(s), stopped = () => signal.aborted || spent() > TOO_LONG;
      if (!heard.length) throw new ToolInputError('Nothing in the song can be heard: every track is off, muted, or has neither an AUDIO module nor a recording.');
      const found = new Map<string, { at: Stretch; reading: Reading }>();
      const read = async (song: Song, at: Stretch, ids: readonly string[]) => {
        const [whole, ...each] = await trueSounds(this.parts.render, song, at, ids, stopped);
        each.forEach((sound, i) => found.set(ids[i], { at, reading: readingOf(sound) }));
        return readingOf(whole);
      };
      const here = heard.filter(t => plan.of(t) === plan.whole).map(t => t.id);
      const m: Measured = { whole: await read(s, plan.whole, here.slice(0, this.parts.most)), tracks: [], left: [], heaviest: [] };
      // Those play as recordings, which cost next to nothing
      const frozen = new Set(s.tracks.filter(t => isFrozen(t) && frozenPart(s, t)).map(t => t.id));
      m.load = await this.#load(songEnginePatch(s, frozen), true);
      m.frozen = frozen.size;
      // Those that rest there, or were too many: where the next of them plays, with all others that play there too
      for (let rest = heard.filter(t => !found.has(t.id)); rest.length && spent() <= LONG; ) {
        const at = plan.of(rest[0]), ids = rest.filter(t => t === rest[0] || playsIn(s, t, at)).slice(0, this.parts.most).map(t => t.id);
        rest = rest.filter(t => !ids.includes(t.id));
        // A render given up for the time counts as left out; one the user stopped ends it all
        await read({ ...s, tracks: heardAlone(s, ids) }, at, ids).catch(e => { if (signal.aborted) throw e; });
      }
      for (const t of heard) {
        const r = found.get(t.id), name = trackName(t);
        if (r) m.tracks.push({ id: t.id, name, ...r, ...(isEffectTrack(t) ? { shared: 'effects' as const } : t.isGroup ? { shared: 'group' as const } : {}) }); else m.left.push(name);
      }
      if ((m.load ?? 0) > HEAVY) {
        const on = signal.aborted || spent() > LONG ? [] : s.tracks.filter(t => isOn(s, t) && !frozen.has(t.id));
        const loads = on.length ? await this.parts.loads(songEnginePatch(s, frozen), on.map(t => enginePatch(t.instrument))).catch(() => []) : [];
        m.heaviest = loads.map((load, i) => ({ name: trackName(on[i]), load })).sort((a, b) => b.load - a.load).slice(0, HEAVIEST);
      }
      const where = barsText(s, plan.whole);
      return { text: measuredText(s, plan, m), error: false, chip: `Measured how loud ${where} ${where.startsWith('bars') ? 'are' : 'is'}` };
    } catch (e) {
      if (e instanceof ToolInputError) return { text: e.message, error: true };
      if (signal.aborted) return { text: 'The user stopped it.', error: true };
      return { text: 'The song could not be measured here: it is too heavy for this computer, or the browser cannot do it. Go on without.', error: true };
    }
  }

  /** The load of a patch, or undefined where it cannot be timed. */
  #load(p: Patch, steady: boolean): Promise<number | undefined> { return this.parts.load(p, steady).catch(() => undefined); }
}
