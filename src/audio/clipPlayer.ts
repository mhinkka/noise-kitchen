// Plays the recordings of audio clips into their tracks' channel strips, so that volume, pan, lanes and sends work on them as on an
// instrument. The transport says what starts when (core/audioClips.ts); this keeps the decoded recordings and the sources playing.
import type { AudioPiece } from '../core/audioClips';
import { getBuffer } from './samples';

/** How long a recording fades in and out where it is cut, in seconds, so that the cut does not click. */
const EDGE = 0.004;

/** What the clip player needs from the engine. */
export interface ClipPlayerHost {
  /** The audio context now: the engine makes a new one when the output changes. */
  ctxOf(): BaseAudioContext;
  /** Where a track's sound goes in: its channel strip. */
  into(trackId: string): AudioNode | undefined;
  /** Makes an offline render wait for work under way, such as decoding. */
  track(work: Promise<unknown>): void;
}

/** One recording playing. */
interface Playing { source: AudioBufferSourceNode; gain: GainNode; end: number }

/** The recordings of a song's audio clips, and those that play. */
export class ClipPlayer {
  private readonly buffers = new Map<string, AudioBuffer | null>();
  private playing: Playing[] = [];

  constructor(private readonly host: ClipPlayerHost) {}

  /** Starts decoding the recordings with these ids that are not ready yet, so that they are when their clips come. */
  load(ids: readonly string[]) {
    for (const id of ids) {
      if (this.buffers.has(id)) continue;
      this.buffers.set(id, null);
      const work = getBuffer(this.host.ctxOf(), id).then(b => { if (b) this.buffers.set(id, b); else this.buffers.delete(id); });
      this.host.track(work);
    }
  }

  /** Whether a recording is decoded and ready to play. */
  ready(id: string) { return !!this.buffers.get(id); }

  /**
   * Plays a piece of a recording on a track: from audio time `when`, `piece.offset` seconds into it, until `until`. One due a little in
   * the past starts now, further into the recording, so that it keeps in time.
   */
  play(trackId: string, piece: AudioPiece, when: number, until: number) {
    const buffer = this.buffers.get(piece.sample), into = this.host.into(trackId);
    if (!buffer || !into || until <= when) return;
    const ctx = this.host.ctxOf(), now = ctx.currentTime, late = Math.max(0, now - when), start = when + late, offset = piece.offset + late;
    if (offset >= buffer.duration || start >= until) return;
    const source = new AudioBufferSourceNode(ctx, { buffer });
    const gain = new GainNode(ctx, { gain: 0 });
    // Fades only where the recording is cut, so that one played from its start keeps its attack
    const g = piece.gain;
    if (offset > 0) { gain.gain.setValueAtTime(0, start); gain.gain.linearRampToValueAtTime(g, start + EDGE); } else gain.gain.setValueAtTime(g, start);
    const end = Math.min(until, start + buffer.duration - offset);
    gain.gain.setValueAtTime(g, Math.max(start, end - EDGE));
    gain.gain.linearRampToValueAtTime(0, end);
    source.connect(gain).connect(into);
    source.start(start, offset);
    source.stop(end + 0.01);
    const p: Playing = { source, gain, end };
    source.onended = () => { gain.disconnect(); this.playing = this.playing.filter(x => x !== p); };
    this.playing.push(p);
  }

  /** Stops every recording at audio time t, with a short fade: the song stopped, jumped or looped. */
  stopAll(t: number) {
    for (const p of this.playing) {
      if (p.end <= t) continue;
      const at = Math.max(t, this.host.ctxOf().currentTime);
      p.gain.gain.cancelScheduledValues(at);
      p.gain.gain.setValueAtTime(p.gain.gain.value, at);
      p.gain.gain.linearRampToValueAtTime(0, at + EDGE);
      try { p.source.stop(at + EDGE + 0.01); } catch { /* already stopped */ }
      p.end = at;
    }
  }

  /** Forgets what plays, for a new audio context: its sources went with the old one. Decoded recordings stay. */
  reset() { this.playing = []; }
}
