// Turns clips and tracks into recordings of themselves (core/bounce.ts): renders each, and keeps the sound as samples once all are rendered, so
// that giving up halfway leaves nothing behind.
import { bounceCuts, BounceRefused, bounceJobs, type Bounced, type BounceCut, type BouncePart, type BounceSound, type BounceWhat } from '../core/bounce';
import type { Clip, Song } from '../core/song';
import { writeWav } from '../core/wavFile';

/** What does the work (Strategy), so that tests need no audio and what is kept is the caller's business. */
export interface BounceWork {
  /** Renders a part, telling how far it is from 0 to 1. Rejects once `cancelled` says so. */
  render(p: BouncePart, onProgress: (share: number) => void, cancelled: () => boolean): Promise<BounceSound>;
  /** Keeps a sound under a name. warning: what the person should know of it. */
  keep(name: string, wav: ArrayBuffer): Promise<{ sample: string; warning?: string }>;
}

/** Makes the recordings for clips or a track. Throws a BounceRefused if they cannot be made, or nothing is heard. */
export async function bounce(s: Song, what: BounceWhat, work: BounceWork, onProgress: (share: number) => void, cancelled: () => boolean): Promise<{ made: Bounced; warning?: string }> {
  const jobs = bounceJobs(s, what), cuts: BounceCut[][] = [];
  for (const [i, { part }] of jobs.entries()) cuts.push(bounceCuts(part, await work.render(part, x => onProgress((i + x) / jobs.length), cancelled)));
  if (!cuts.flat().length) throw new BounceRefused('Nothing is heard there, so there is nothing to record.');
  const made = new Map<string, Clip[]>();
  let warning: string | undefined;
  for (const [i, job] of jobs.entries()) {
    const clips: Clip[] = [];
    for (const { clip, channels, rate } of cuts[i]) {
      const kept = await work.keep(job.name(clip), writeWav(channels, rate));
      warning ??= kept.warning;
      clips.push({ ...clip, audio: { ...clip.audio, sample: kept.sample } });
    }
    made.set(job.clip ?? ('track' in what ? what.track : ''), clips);
  }
  return { made, ...(warning ? { warning } : {}) };
}
