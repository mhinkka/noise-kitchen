// Wavetables to and from files: keeping one as a sample of this browser, listing those kept, and saving one as a file for other synths.
import { addSample, listSamples, sampleName, storedSample } from '../../audio/samples';
import { loadedTables, tableNow } from '../../audio/loadedTables';
import { sameCategory } from '../../core/categories';
import { readWav, writeFrames, type WavSound } from '../../core/wavFile';
import { waveName, type LoadedWave, type Wave } from '../../core/wavetable';
import { framesIn, guessSize, wavetableFile } from '../../core/wavetableFrom';
import { saveFile } from '../download';

/** The category of samples that are wavetables, by which the menu of tables finds them. */
export const WAVETABLES = 'Wavetables';

/** Those kept in this browser. */
export const keptTables = () => listSamples().filter(s => s.category && sameCategory(s.category, WAVETABLES));

/** One kept, with the length of its frames as its file tells it; null where the file cannot be read. */
export function keptWaveOf(id: string): LoadedWave | null {
  const bytes = storedSample(id)?.bytes, wav = bytes && readWav(bytes);
  return wav ? { sample: id, size: guessSize(wav).size } : null;
}

/** What a sample is as a wavetable, as far as is known: one opened from a file, or the waves found in a recording. */
export function waveOfSample(id: string): Wave | undefined {
  const frames = loadedTables.foundIn(id);
  return keptTables().some(s => s.id === id) ? keptWaveOf(id) ?? undefined : frames && { frames };
}

/** Keeps the frames of a file as a sample, whose file then tells how long they are. saved: whether the browser will still have it after a reload. */
export async function keepTable(ctx: BaseAudioContext, name: string, { channels: [x], rate }: WavSound, size: number): Promise<{ wave: LoadedWave; saved: boolean }> {
  const { id, saved } = await addSample(ctx, name, writeFrames(x.slice(0, framesIn(x.length, size).used * size), size, rate), { category: WAVETABLES });
  return { wave: { sample: id, size }, saved };
}

/** Saves a wavetable as a WAV file. False while it is not ready. */
export async function saveTable(w: Wave | undefined, title: string): Promise<boolean> {
  const table = tableNow(w);
  if (!table || table === 'missing') return false;
  const name = waveName(w, sampleName);
  await saveFile(`${(name === 'My own' ? `${title} wavetable` : name).replace(/[\\/:*?"<>|]/g, ' ').trim()}.wav`, new Blob([wavetableFile(table)], { type: 'audio/wav' }), 'audio/wav');
  return true;
}
