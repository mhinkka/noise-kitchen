// Analysing sounds, in a worker: of samples, whose results are kept while the page is open and their sound stays the same, and of any other
// sound given. Nothing of it is stored. The rules are in core/analysis/.
import { analysed, melodyFound, type Analysis, type AnalysisJob, type MelodyFound, type MelodyJob } from '../core/analysis/analysed';
import type { Melody } from '../core/analysis/melody';
import type { Hit } from '../core/onsets';
import type { LevelCourse } from '../core/silence';
import type { SoundFacts } from '../core/analysis/soundFacts';
import type { Spectrogram } from '../core/analysis/spectrogram';
import AnalysisWorker from './analysisWorker?worker&inline';
import { onSampleSounds } from './samples';
import { WorkerRunner } from './workerRunner';
import { zoneSounds } from './zoneSounds';

/** How many samples' results are kept. With its picture one takes about half a megabyte. */
const KEEP = 40;

/** A sample with what was found. scale: how many samples of the buffer make one of its file. */
export interface AnalysedSample extends Analysis { buffer: AudioBuffer; scale: number }
/** One with its picture. */
export type Pictured<A extends Analysis = Analysis> = A & { picture: Spectrogram };

/** The channels of a buffer. */
export const channelsOf = (b: AudioBuffer) => Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));

/** Analyses, and keeps what was found of samples. */
export class SoundAnalysis {
  private readonly runner = new WorkerRunner<AnalysisJob, Analysis>(() => new AnalysisWorker(), analysed);
  /** A worker of its own, so that nothing waits for a long recording to be followed. */
  private readonly singer = new WorkerRunner<MelodyJob, MelodyFound>(() => new AnalysisWorker(), melodyFound);
  /** The melodies found, by sample id: a few kilobytes each. */
  private readonly melodies = new Map<string, Melody | null>();
  /** What is kept of all samples measured, by sample id: their hits, less than a kilobyte each, and their level along the way, 12 kilobytes a minute. */
  private readonly measured = new Map<string, Pick<SoundFacts, 'hits' | 'levels'>>();
  /** By sample id, the latest used last. */
  private readonly kept = new Map<string, { picture: boolean; found: Promise<AnalysedSample | null> }>();

  /** Analyses a sound, with its picture. */
  async pictureOf(b: AudioBuffer): Promise<Pictured> { return await this.runner.run({ channels: channelsOf(b), rate: b.sampleRate, picture: true }) as Pictured; }
  /** Measures a sound, without a picture. */
  async factsOf(channels: Float32Array[], rate: number) { return (await this.runner.run({ channels, rate, picture: false })).facts; }

  /** Analyses a sample at the rate of its own file where it can be read; null if it is not in this browser. picture: whether its picture is wanted. */
  sample(ctx: BaseAudioContext, id: string, picture: true): Promise<Pictured<AnalysedSample> | null>;
  sample(ctx: BaseAudioContext, id: string, picture?: boolean): Promise<AnalysedSample | null>;
  sample(ctx: BaseAudioContext, id: string, picture = false): Promise<AnalysedSample | null> {
    const had = this.kept.get(id), use = had && (had.picture || !picture) ? had : { picture, found: this.work(ctx, id, picture) };
    this.kept.delete(id);
    this.kept.set(id, use);
    if (this.kept.size > KEEP) this.kept.delete(this.kept.keys().next().value!);
    // One that failed, or was missing, may be there next time
    const drop = () => { if (this.kept.get(id) === use) this.kept.delete(id); };
    if (use !== had) void use.found.then(f => { if (!f) drop(); }, drop);
    return use.found;
  }

  /** The melody of a sample; null if it has none that can be followed, or is not in this browser. */
  async melody(ctx: BaseAudioContext, id: string): Promise<Melody | null> {
    const had = this.melodies.get(id);
    if (had !== undefined) return had;
    const plain = await zoneSounds.sample(ctx, id);
    if (!plain) return null;
    const { melody } = await this.singer.run({ channels: channelsOf(plain.buffer), rate: plain.buffer.sampleRate, melody: true });
    this.melodies.set(id, melody);
    return melody;
  }
  /** The melody of a sample if it was found before. */
  melodyKnown(id: string): Melody | undefined { return this.melodies.get(id) ?? undefined; }

  /** The hits of a sample; null if it is not in this browser. */
  async hits(ctx: BaseAudioContext, id: string): Promise<readonly Hit[] | null> { return (await this.measure(ctx, id))?.hits ?? null; }
  /** The hits of a sample if it was measured before. */
  hitsKnown(id: string): readonly Hit[] | undefined { return this.measured.get(id)?.hits; }
  /** The level of a sample along the way; null if it is not in this browser. */
  async levels(ctx: BaseAudioContext, id: string): Promise<LevelCourse | null> { return (await this.measure(ctx, id))?.levels ?? null; }
  /** The same if it was measured before. */
  levelsKnown(id: string): LevelCourse | undefined { return this.measured.get(id)?.levels; }

  /** Forgets what was found of some samples. */
  forget(ids: ReadonlySet<string>) { ids.forEach(id => { this.kept.delete(id); this.melodies.delete(id); this.measured.delete(id); }); }

  private async measure(ctx: BaseAudioContext, id: string) { return this.measured.get(id) ?? (await this.sample(ctx, id))?.facts; }

  private async work(ctx: BaseAudioContext, id: string, picture: boolean): Promise<AnalysedSample | null> {
    const plain = await zoneSounds.sample(ctx, id);
    if (!plain) return null;
    const { buffer, scale } = plain;
    const found = await this.runner.run({ channels: channelsOf(buffer), rate: buffer.sampleRate, picture });
    this.measured.set(id, { hits: found.facts.hits, levels: found.facts.levels });
    return { buffer, scale, ...found };
  }
}

/** The one that all use. */
export const soundAnalysis = new SoundAnalysis();
onSampleSounds(ids => soundAnalysis.forget(ids));

/** The hits of some samples, found first where they are not known, as a function that gives those of each; none for one that cannot be read. */
export async function hitsOfSamples(ctx: BaseAudioContext, ids: readonly string[]): Promise<(id: string) => readonly Hit[]> {
  const found = new Map(await Promise.all([...new Set(ids)].map(async id => [id, await soundAnalysis.hits(ctx, id).catch(() => null) ?? []] as const)));
  return id => found.get(id) ?? [];
}

/** The levels of some samples along the way, found first where they are not known; those that cannot be read are left out. */
export async function levelsOfSamples(ctx: BaseAudioContext, ids: readonly string[]): Promise<ReadonlyMap<string, LevelCourse>> {
  const found = await Promise.all([...new Set(ids)].map(async id => [id, await soundAnalysis.levels(ctx, id).catch(() => null)] as const));
  return new Map(found.flatMap(([id, levels]) => (levels ? [[id, levels] as const] : [])));
}
