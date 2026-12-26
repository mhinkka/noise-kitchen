// The samples a person loaded that instruments use, and the recordings of a song's audio clips: which they are, and putting them inside a file.
import { songTakes } from '../core/audioClips';
import type { Stretch } from '../core/audioTime';
import { partsNeeded, withParts, type SamplePart } from '../core/sampleParts';
import type { Song } from '../core/song';
import { sampleIds } from '../core/subpatch';
import type { Patch } from '../core/types';
import { cutWav, writeWav } from '../core/wavFile';
import { embedded, exportSamples, isBuiltin, loadedSample, type EmbeddedSamples } from '../audio/samples';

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

/** A part of a sample as a file: cut out of a WAV file as it is, or of a compressed one, which cannot be cut, as a new WAV file. Null if that would not be smaller. */
async function cutSample(bytes: ArrayBuffer, { from, to }: Stretch): Promise<{ bytes: ArrayBuffer; from: number; to: number } | null> {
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

/** The song with each recording cut to the parts it needs (core/sampleParts.ts), and those parts, ready for its file. The samples in this browser stay as they are. */
async function cutToParts(s: Song): Promise<{ song: Song; samples: EmbeddedSamples }> {
  const made = new Map<string, SamplePart[]>(), samples: EmbeddedSamples = {};
  for (const [id, stretches] of partsNeeded(s)) {
    const whole = isBuiltin(id) ? undefined : await loadedSample(id);
    if (!whole) continue;
    const cuts = [];
    for (const p of stretches) cuts.push(await cutSample(whole.bytes, p));
    if (!cuts.every(c => c !== null) || cuts.reduce((n, c) => n + c.bytes.byteLength, 0) > whole.bytes.byteLength * SMALLER) continue;
    made.set(id, cuts.map(({ bytes, from, to }, i) => {
      // The same part always has the same id, so that opening the file twice brings it only once
      const part = { from, to, id: `${id}-part-${Math.round(from * 1000)}-${Math.round(to * 1000)}` };
      samples[part.id] = embedded({ ...whole, name: `${whole.name} (part${cuts.length > 1 ? ` ${i + 1}` : ''})`, bytes });
      return part;
    }));
  }
  return { song: withParts(s, made), samples };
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
