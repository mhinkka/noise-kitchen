// Measures the sound of an export and brings it to a loudness, in a worker, as a long song takes a second or two (core/mastering.ts).
import { mastered, type MasterJob, type Mastered } from '../core/mastering';
import MasteringWorker from './masteringWorker?worker&inline';
import { WorkerRunner } from './workerRunner';

const runner = new WorkerRunner<MasterJob, Mastered>(() => new MasteringWorker(), mastered);

/** Measures a sound as it will be in a file, of one channel if mono, and brings it to `target` LUFS if given. The sound itself stays as it is. */
export const master = (sound: AudioBuffer, mono: boolean, target?: number): Promise<Mastered> =>
  runner.run({ channels: Array.from({ length: sound.numberOfChannels }, (_, c) => sound.getChannelData(c)), rate: sound.sampleRate, mono, target });

/** The sound to save: that of the export, or the one made of it. */
export function finished(sound: AudioBuffer, { channels }: Mastered): AudioBuffer {
  if (!channels) return sound;
  const out = new AudioBuffer({ numberOfChannels: channels.length, length: sound.length, sampleRate: sound.sampleRate });
  channels.forEach((c, i) => out.copyToChannel(c, i));
  return out;
}
