// The samples a person loaded that instruments use, and the recordings of a song's audio clips: which they are, and putting them inside a file.
import { songTakes } from '../core/audioClips';
import type { Stretch } from '../core/audioTime';
import { partsNeeded, withParts, type SamplePart } from '../core/sampleParts';
import type { Song } from '../core/song';
import { sampleIds } from '../core/subpatch';
import type { Patch } from '../core/types';
import { cutWav, writeWav } from '../core/wavFile';
import { embedded, exportSamples, isBuiltin, loadedSample, storedSample, type EmbeddedSamples, type StoredSample } from '../audio/samples';

/** The ids of the loaded samples these instruments use, inside sub-patches too. The app's own samples are left out. */
export const loadedSamples = (patches: readonly Patch[]) =>
  [...new Set(patches.flatMap(sampleIds))].filter(id => !isBuiltin(id));

/** The `samples` field of a file holding these instruments: nothing when they use no loaded samples. */
export async function embedSamples(patches: readonly Patch[], more: readonly string[] = []): Promise<{ samples?: EmbeddedSamples }> {
  const ids = [...new Set([...loadedSamples(patches), ...more.filter(id => !isBuiltin(id))])];
  return ids.length ? { samples: await exportSamples(ids) } : {};
}

/** The recordings of a song's audio clips that are not the app's own samples, which every browser has. */
export const loadedTakes = (s: Song) => songTakes(s).filter(id => !isBuiltin(id));

/** A part cut out of a sample: its file, and where it was. */
interface Cut extends Stretch { bytes: ArrayBuffer }

/** A part of a sample as a file: cut out of a WAV file as it is, or of a compressed one, which cannot be cut, as a new WAV file. Null if that would not be smaller. */
async function cutSample(bytes: ArrayBuffer, { from, to }: Stretch): Promise<Cut | null> {
  const cut = cutWav(bytes, from, to);
  if (cut) return cut;
  const sound = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(bytes.slice(0)).catch(() => null);
  if (!sound) return null;
  const rate = sound.sampleRate, first = Math.floor(from * rate), last = Math.min(sound.length, Math.ceil(to * rate));
  if (last <= first || (last - first) * sound.numberOfChannels * 2 > bytes.byteLength * SMALLER) return null;
  const channels = Array.from({ length: sound.numberOfChannels }, (_, c) => Int16Array.from(sound.getChannelData(c).subarray(first, last), x => Math.round(Math.max(-1, Math.min(1, x)) * 32767)));
  return { bytes: writeWav(channels, rate), from: first / rate, to: last / rate };
}
/** How much of the size of a compressed sample a part of it may have. */
const SMALLER = 0.8;

/** Gathers the parts made of recordings, where they leave out enough. */
class Parts {
  readonly #made = new Map<string, SamplePart[]>();
  readonly #samples: EmbeddedSamples = {};

  add(id: string, whole: StoredSample, cuts: readonly (Cut | null)[]) {
    const all = cuts.filter(c => c !== null);
    if (all.length < cuts.length || all.reduce((n, c) => n + c.bytes.byteLength, 0) > whole.bytes.byteLength * SMALLER) return;
    this.#made.set(id, all.map(({ bytes, from, to }, i) => {
      // The same part always has the same id, so that opening the file twice brings it only once
      const part = { from, to, id: `${id}-part-${Math.round(from * 1000)}-${Math.round(to * 1000)}` };
      this.#samples[part.id] = embedded({ ...whole, name: `${whole.name} (part${all.length > 1 ? ` ${i + 1}` : ''})`, bytes });
      return part;
    }));
  }
  /** The song playing the parts, and the parts. */
  of = (s: Song) => ({ song: withParts(s, this.#made), samples: this.#samples });
}

/** The song with each recording cut to the parts it needs, as cutToParts does, but at once: only WAV files are cut, others stay whole and are left to the caller. */
export function partsNow(s: Song): { song: Song; samples: EmbeddedSamples } {
  const parts = new Parts();
  for (const [id, stretches] of partsNeeded(s)) {
    const whole = isBuiltin(id) ? undefined : storedSample(id);
    if (whole) parts.add(id, whole, stretches.map(p => cutWav(whole.bytes, p.from, p.to)));
  }
  return parts.of(s);
}

/** The loaded samples with these ids, ready for a file, at once. */
export const samplesNow = (ids: readonly string[]): EmbeddedSamples => Object.fromEntries(ids.flatMap(id => { const s = storedSample(id); return s ? [[id, embedded(s)]] : []; }));

/** The song with each recording cut to the parts it needs (core/sampleParts.ts), and those parts, ready for its file. The samples in this browser stay as they are. */
async function cutToParts(s: Song): Promise<{ song: Song; samples: EmbeddedSamples }> {
  const parts = new Parts();
  for (const [id, stretches] of partsNeeded(s)) {
    const whole = isBuiltin(id) ? undefined : await loadedSample(id);
    if (!whole) continue;
    const cuts = [];
    for (const p of stretches) cuts.push(await cutSample(whole.bytes, p));
    parts.add(id, whole, cuts);
  }
  return parts.of(s);
}

/**
 * What a song's file holds: the song, and with it the loaded samples of its instruments and the recordings of its audio clips. parts: leaves out
 * what no clip plays of them, for which the song in the file plays the parts.
 */
export async function songWithSamples(s: Song, parts: boolean): Promise<{ song: Song; samples?: EmbeddedSamples }> {
  const { song, samples } = parts ? await cutToParts(s) : { song: s, samples: {} };
  const whole = await embedSamples(song.tracks.map(t => t.instrument), songTakes(song).filter(id => !samples[id])), all = { ...whole.samples, ...samples };
  return { song, ...(Object.keys(all).length ? { samples: all } : {}) };
}
