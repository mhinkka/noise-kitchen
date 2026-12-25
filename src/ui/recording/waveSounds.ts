// The decoded sound of recordings, for drawing them from near: the peaks kept for the timeline (tracks/takePeaks.ts) are too coarse to place a cut
// by. A recording is asked for only once it is looked at so closely. Observer: the picture is drawn again once it is there.
import { getBuffer, onSampleSounds } from '../../audio/samples';
import type { Sound } from '../../core/waveColumns';

/** The sounds asked for. They are those the engine plays, not copies. */
class WaveSounds {
  private readonly known = new Map<string, AudioBuffer | null>();
  private readonly listeners = new Set<() => void>();
  private ctx?: BaseAudioContext;
  private count = 0;

  /** The sound of a recording, or undefined until it is decoded, or if it is not in this browser. Ask each time it is drawn, and do not keep it: Firefox empties these arrays once the recording plays. */
  get(id: string): Sound | undefined {
    const known = this.known.get(id);
    if (known === undefined) { this.known.set(id, null); void this.decode(id); }
    return known ? { rate: known.sampleRate, channels: Array.from({ length: Math.min(2, known.numberOfChannels) }, (_, i) => known.getChannelData(i)) } : undefined;
  }
  /** Calls cb when a sound is ready. Returns a function that stops listening. */
  readonly subscribe = (cb: () => void) => { this.listeners.add(cb); return () => { this.listeners.delete(cb); }; };
  /** A number that changes whenever there is something new. */
  readonly version = () => this.count;
  /** Forgets recordings whose sound came or went, or all. */
  forget(ids?: ReadonlySet<string>) {
    if (ids) ids.forEach(id => this.known.delete(id)); else this.known.clear();
    this.tell();
  }

  private tell() { this.count++; this.listeners.forEach(cb => cb()); }
  private async decode(id: string) {
    this.ctx ??= new OfflineAudioContext(1, 1, 44100);
    const buffer = await getBuffer(this.ctx, id).catch(() => null);
    if (!buffer || !this.known.has(id)) return;
    this.known.set(id, buffer);
    this.tell();
  }
}

/** The one store of them. */
export const waveSounds = new WaveSounds();
onSampleSounds(ids => waveSounds.forget(ids));
