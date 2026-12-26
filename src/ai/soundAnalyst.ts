// Analyses sounds for the assistant (core/ai/analysisTool.ts): samples of this browser, or bars of the song or a test note rendered as
// the measurer does. It stops with the answer. See decisions 92 and 151.
import { analysisAsked, loopOf, pieceText, samplesText, testNoteText, type AnalysedSampleFacts, type AnalysisAsked, type TestAsked, type TestNote } from '../core/ai/analysisTool';
import { barsText } from '../core/ai/measureTool';
import { ToolInputError } from '../core/ai/toolInput';
import type { Melody } from '../core/analysis/melody';
import type { SoundFacts } from '../core/analysis/soundFacts';
import { noteName } from '../core/params';
import { pieceOf, type SongPiece } from '../core/analysis/songParts';
import type { Song } from '../core/song';
import type { Loop } from '../core/wavFile';
import type { ToolOutcome } from '../core/ai/toolOutcome';
import { trueSound, type MeasureParts, type Sound } from './songMeasurer';

/** What does the work (Strategy), so that tests need no audio. */
export interface AnalystParts extends Pick<MeasureParts, 'render' | 'now'> {
  /** The samples of this browser. */
  list(): readonly { id: string; name: string }[];
  /** Analyses a sample, or null if it cannot be read. */
  sample(id: string, loop?: Loop): Promise<AnalysedSampleFacts | null>;
  /** The melody of a sample, or null if it has none that can be followed. */
  melody(id: string): Promise<Melody | null>;
  facts(sound: Sound): Promise<SoundFacts>;
  /** Finds the waves in a sample that WAVE can play as a wavetable, for setWavetable; false if it has no clear note. */
  waves(id: string): Promise<boolean>;
}

/** The longest the two renders of a call may take together, in ms: claude.ai gives a tool 150 seconds. */
const TOO_LONG = 110_000;

/** A sound shorter than this holds no melody, in seconds. */
const MELODY_SECS = 0.8;

/** Runs the tool. */
export class SoundAnalyst {
  constructor(private readonly parts: AnalystParts) {}

  async run(s: Song, input: unknown, signal: AbortSignal): Promise<ToolOutcome> {
    try {
      const asked = analysisAsked(s, input);
      if ('test' in asked) return await this.#test(asked, signal);
      return 'samples' in asked ? await this.#samples(s, asked.samples, signal) : await this.#piece(s, asked, signal);
    } catch (e) {
      if (e instanceof ToolInputError) return { text: e.message, error: true };
      if (signal.aborted) return { text: 'The user stopped it.', error: true };
      return { text: 'It could not be analysed here: it is too heavy for this computer, or the browser cannot do it. Go on without.', error: true };
    }
  }

  /** The facts of samples in a line each, for a question that tells of many. Those that cannot be read are left out. */
  async facts(ids: readonly string[]): Promise<AnalysedSampleFacts[]> {
    const out: AnalysedSampleFacts[] = [];
    for (const id of ids) { const f = await this.parts.sample(id).catch(() => null); if (f) out.push(f); }
    return out;
  }

  async #samples(s: Song, keys: readonly string[], signal: AbortSignal): Promise<ToolOutcome> {
    const all = this.parts.list(), found: AnalysedSampleFacts[] = [], missing: string[] = [];
    for (const key of keys) {
      const k = key.trim().toLowerCase(), it = all.find(x => x.id.toLowerCase() === k) ?? all.find(x => x.name.trim().toLowerCase() === k);
      const f = it && await this.parts.sample(it.id, loopOf(s, it.id));
      // One clear note is no melody
      if (f && f.facts.secs >= MELODY_SECS && !f.facts.pitch?.sure) f.melody = await this.parts.melody(f.id).catch(() => null);
      if (f?.facts.peak) f.waves = await this.parts.waves(f.id).catch(() => false);
      if (signal.aborted) throw new Error('stopped');
      if (f) found.push(f); else missing.push(key);
    }
    if (!found.length) throw new ToolInputError(`None of these samples is in this browser: ${missing.join(', ')}. list_saved lists those that are.`);
    return { text: samplesText(s, found, missing), error: false, chip: `Analysed ${found.length === 1 ? `“${found[0].name}”` : `${found.length} samples`}` };
  }

  async #test({ test, over }: TestAsked, signal: AbortSignal): Promise<ToolOutcome> {
    const began = this.parts.now(), stop = () => signal.aborted || this.parts.now() - began > TOO_LONG;
    const read = async (n: TestNote) => this.parts.facts(await trueSound(this.parts.render, n.song, n.at, stop));
    const of = await read(test), other = over && { note: over, facts: await read(over) };
    return { text: testNoteText(test, of, other), error: false, chip: `Analysed ${noteName(test.pitch - 60)} on ${test.name}${over ? ` against ${over.name}` : ''}` };
  }

  async #piece(s: Song, asked: Extract<AnalysisAsked, { piece: SongPiece }>, signal: AbortSignal): Promise<ToolOutcome> {
    const began = this.parts.now(), stop = () => signal.aborted || this.parts.now() - began > TOO_LONG;
    const read = async (piece: SongPiece, name: string) => {
      const song = pieceOf(s, piece);
      if (!song) throw new ToolInputError(`Nothing of ${name} can be heard: it is off, muted, silenced by a solo, an effect track, or has neither an AUDIO module nor a recording.`);
      return this.parts.facts(await trueSound(this.parts.render, song, asked.at, stop));
    };
    const of = await read(asked.piece, asked.name), over = asked.over && await read(asked.over.piece, asked.over.name);
    return { text: pieceText(s, asked, of, over), error: false, chip: `Analysed ${asked.name}${asked.over ? ` against ${asked.over.name}` : ''} in ${barsText(s, asked.at)}` };
  }
}
