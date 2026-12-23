// Plays the recordings of frozen tracks (core/freeze.ts) into their tracks' channel strips, in place of their instruments. The transport tells it
// at every stretch of the song where the song is, and it plays on, or goes there if it is anywhere else: after a loop, a jump or a hold-up.
import type { SoundPiece } from '../core/freeze';
import { EDGE } from '../core/clipFades';

/** A recording of a track's instrument, from the first beat of the song. */
export interface FrozenSound { pieces: readonly { at: number; buffer: AudioBuffer }[]; bytes: number }

/** A recording ready to play. */
export const frozenSound = (pieces: readonly SoundPiece[], rate: number): FrozenSound => ({
  bytes: pieces.reduce((n, p) => n + p.channels.length * p.channels[0].length * 4, 0),
  pieces: pieces.map(({ at, channels }) => {
    const buffer = new AudioBuffer({ numberOfChannels: channels.length, length: channels[0].length, sampleRate: rate });
    channels.forEach((c, i) => buffer.copyToChannel(c, i));
    return { at, buffer };
  }),
});

/** What the player needs from the engine: the audio context now, and where a track's sound goes in. */
export interface FrozenPlayerHost { ctxOf(): BaseAudioContext; into(trackId: string): AudioNode | undefined }

/** How far the song may be from the recording before it is started anew, in seconds. */
const APART = 0.002;

/** A recording playing. zero: when its first moment would have played, on the audio clock. */
interface Run { sound: FrozenSound; zero: number; gain: GainNode; sources: AudioBufferSourceNode[] }

/** The recordings of the frozen tracks, and those that play. */
export class FrozenPlayer {
  private sounds: ReadonlyMap<string, FrozenSound> = new Map();
  private readonly runs = new Map<string, Run>();

  constructor(private readonly host: FrozenPlayerHost) {}

  /** The recordings to play from now on, by track. Those that are gone stop. */
  set(sounds: ReadonlyMap<string, FrozenSound>) {
    this.sounds = sounds;
    for (const [id, r] of [...this.runs]) if (sounds.get(id) !== r.sound) this.end(id, this.host.ctxOf().currentTime);
  }

  /** The song is `offset` seconds from its first beat at audio time `when`: the track's recording plays there. */
  follow(trackId: string, offset: number, when: number) {
    const sound = this.sounds.get(trackId), into = this.host.into(trackId), run = this.runs.get(trackId), zero = when - offset;
    if (!sound || !into || (run && Math.abs(run.zero - zero) < APART)) return;
    const ctx = this.host.ctxOf(), start = Math.max(when, ctx.currentTime);
    if (run) this.end(trackId, start);
    const gain = new GainNode(ctx, { gain: 0 }), begun = start - zero;
    gain.gain.setValueAtTime(begun > EDGE ? 0 : 1, start);
    gain.gain.linearRampToValueAtTime(1, start + EDGE);
    gain.connect(into);
    const sources = sound.pieces.flatMap(({ at, buffer }) => {
      if (at + buffer.duration <= begun) return [];
      const source = new AudioBufferSourceNode(ctx, { buffer });
      source.connect(gain);
      source.start(Math.max(start, zero + at), Math.max(0, begun - at));
      return [source];
    });
    this.runs.set(trackId, { sound, zero, gain, sources });
  }

  /** Stops every recording at audio time t, with a short fade. */
  stopAll(t: number) { for (const id of [...this.runs.keys()]) this.end(id, t); }

  private end(trackId: string, t: number) {
    const run = this.runs.get(trackId), at = Math.max(t, this.host.ctxOf().currentTime);
    if (!run) return;
    this.runs.delete(trackId);
    run.gain.gain.setValueAtTime(1, at);
    run.gain.gain.linearRampToValueAtTime(0, at + EDGE);
    for (const s of run.sources) s.stop(at + EDGE + 0.01);
    const last = run.sources[run.sources.length - 1];
    if (last) last.onended = () => run.gain.disconnect(); else run.gain.disconnect();
  }

  /** Forgets what plays, for a new audio context: its sources went with the old one. */
  reset() { this.runs.clear(); }
}
