// Measures the song for the assistant (core/ai/measureTool.ts): renders the bars chosen, whole and track by track, as an export of stems
// does, reads their levels, and times the sound. It gives up on what is left when it has taken long, as claude.ai lets a tool run for 150
// seconds at most, and stops with the answer. See decision 71.
import { barEarlier } from '../core/bars';
import { HEAVY, measuredText, measurePlan, barsText, type Measured, type Reading, type Stretch } from '../core/ai/measureTool';
import { ToolInputError } from '../core/ai/toolInput';
import { enginePatch } from '../core/bypass';
import { frozenPart, isFrozen } from '../core/freeze';
import { isOn } from '../core/groups';
import { loudnessOf, peakOf, toneOf } from '../core/loudness';
import { songEnginePatch, trackName, type Song } from '../core/song';
import { heardTracks, stemsOf } from '../core/songShare';
import { secondsBetween } from '../core/songTime';
import type { Patch } from '../core/types';
import type { ToolOutcome } from '../core/ai/toolOutcome';

/** A sound rendered: one array for each channel. */
export interface Sound { channels: readonly Float32Array[]; rate: number }

/** What does the work (Strategy), so that tests need no audio. */
export interface MeasureParts {
  /** Renders a song between two beats. Rejects once `cancelled` says so. */
  render(s: Song, at: Stretch, cancelled: () => boolean): Promise<Sound>;
  /** How long a patch takes to compute, as a share of real time, with every voice sounding. steady: timed twice, for a surer figure. */
  load(p: Patch, steady: boolean): Promise<number>;
  now(): number;
}

/** How long the measuring may take before it leaves the rest out, in ms; the whole song alone may take as long as one render lasts at most. */
const LONG = 60_000, TOO_LONG = 110_000;
/** Songs are rendered this quiet, so that the limiter at the output leaves them alone, and the levels are worked back. */
const QUIET = 0.1;
/** The most tracks told as the heaviest. */
const HEAVIEST = 3;

/** The song with its output turned down, its line of the master volume too. */
const quiet = (s: Song): Song => ({ ...s, vol: (s.vol ?? 1) * QUIET, ...(s.auto?.vol ? { auto: { ...s.auto, vol: s.auto.vol.map(([beat, v]) => [beat, v * QUIET] as const) } } : {}) });

/** Renders a stretch of a song, from a bar before it, so that what rings on from there counts, and quietly, below the limiter, with its levels worked back. */
export async function trueSound(render: MeasureParts['render'], s: Song, { from, to }: Stretch, cancelled: () => boolean): Promise<Sound> {
  const early = barEarlier(s, from), { channels, rate } = await render(quiet(s), { from: early, to }, cancelled), skip = Math.round(secondsBetween(s, early, from) * rate);
  return { rate, channels: channels.map(c => c.slice(skip).map(v => v / QUIET)) };
}

/** Measures songs, one tool call at a time. */
export class SongMeasurer {
  constructor(private readonly parts: MeasureParts) {}

  /** Runs the tool. Its chip says which bars were measured. */
  async run(s: Song, input: unknown, signal: AbortSignal): Promise<ToolOutcome> {
    const began = this.parts.now(), spent = () => this.parts.now() - began;
    try {
      const plan = measurePlan(s, input), stems = stemsOf(s);
      if (!heardTracks(s).length) throw new ToolInputError('Nothing in the song can be heard: every track is off, muted, or has neither an AUDIO module nor a recording.');
      const m: Measured = { whole: await this.#read(s, plan.whole, () => signal.aborted || spent() > TOO_LONG), tracks: [], left: [], heaviest: [] };
      // Those play as recordings, which cost next to nothing
      const frozen = new Set(s.tracks.filter(t => isFrozen(t) && frozenPart(s, t)).map(t => t.id));
      m.load = await this.#load(songEnginePatch(s, frozen), true);
      m.frozen = frozen.size;
      for (const { song } of stems) {
        const t = song.tracks[0], name = trackName(t), at = plan.of(t);
        // A render given up for the time counts as left out; one the user stopped ends it all
        const r = spent() > LONG ? null : await this.#read(song, at, () => signal.aborted || spent() > TOO_LONG).catch(e => { if (signal.aborted) throw e; return null; });
        if (r) m.tracks.push({ id: t.id, name, at, reading: r }); else m.left.push(name);
      }
      if ((m.load ?? 0) > HEAVY) {
        for (const t of s.tracks) {
          if (!isOn(s, t) || frozen.has(t.id) || signal.aborted || spent() > LONG) continue;
          const load = await this.#load(enginePatch(t.instrument), false);
          if (load !== undefined) m.heaviest.push({ name: trackName(t), load });
        }
        m.heaviest = m.heaviest.sort((a, b) => b.load - a.load).slice(0, HEAVIEST);
      }
      const where = barsText(s, plan.whole);
      return { text: measuredText(s, plan, m), error: false, chip: `Measured how loud ${where} ${where.startsWith('bars') ? 'are' : 'is'}` };
    } catch (e) {
      if (e instanceof ToolInputError) return { text: e.message, error: true };
      if (signal.aborted) return { text: 'The user stopped it.', error: true };
      return { text: 'The song could not be measured here: it is too heavy for this computer, or the browser cannot do it. Go on without.', error: true };
    }
  }

  /** The levels of a stretch of a song. */
  async #read(s: Song, at: Stretch, cancelled: () => boolean): Promise<Reading> {
    const { channels, rate } = await trueSound(this.parts.render, s, at, cancelled);
    return { loudness: loudnessOf(channels, rate), peak: peakOf(channels), tone: toneOf(channels, rate) };
  }

  /** The load of a patch, or undefined where it cannot be timed. */
  #load(p: Patch, steady: boolean): Promise<number | undefined> { return this.parts.load(p, steady).catch(() => undefined); }
}
