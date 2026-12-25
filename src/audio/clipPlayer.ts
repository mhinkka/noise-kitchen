// Plays the recordings of audio clips into their tracks' channel strips, so that volume, pan, lanes and sends work on them as on an
// instrument. The transport says what starts when (core/audioClips.ts); this keeps the decoded recordings and the sources playing.
import type { AudioPiece } from '../core/audioClips';
import { sampleOfKey, type Fitted } from '../core/audioTime';
import { EDGE, gainPoints } from '../core/clipFades';
import { fittedTakes } from './fittedTakes';
import { getBuffer } from './samples';

/** What the clip player needs from the engine. */
export interface ClipPlayerHost {
  /** The audio context now: the engine makes a new one when the output changes. */
  ctxOf(): BaseAudioContext;
  /** Where a track's sound goes in: its channel strip. */
  into(trackId: string): AudioNode | undefined;
  /** Makes an offline render wait for work under way, such as decoding. */
  track(work: Promise<unknown>): void;
  /** Told when recordings are stretched to the tempo that were not ready before. */
  fittedReady(): void;
}

/** How long the tempo must stay as it is before recordings are stretched to it, in milliseconds: a dragged one passes many by. */
const SETTLE = 200;

/** One recording playing. */
interface Playing { track: string; source: AudioBufferSourceNode; gain: GainNode; end: number }

/** The recordings of a song's audio clips, and those that play. */
export class ClipPlayer {
  private readonly buffers = new Map<string, AudioBuffer | null>();
  /** The stretched recordings the song needs, by key: null while one is being made. */
  private fitted = new Map<string, AudioBuffer | null>();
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

  /** Has the song's recordings stretched as it needs them now, and forgets the others. */
  fit(all: readonly Fitted[]) {
    const { fitted: had } = this, ctx = this.host.ctxOf();
    this.fitted = new Map(all.map(f => [f.key, had.get(f.key) ?? fittedTakes.get(f.key) ?? null]));
    for (const f of all) {
      if (this.fitted.get(f.key) || had.has(f.key)) continue;
      // An offline render waits for them, so there is nothing to settle
      const work = fittedTakes.make(ctx, f, () => this.fitted.has(f.key), ctx instanceof OfflineAudioContext ? 0 : SETTLE).then(b => {
        if (!this.fitted.has(f.key)) return;
        // One that could not be made is asked for again when the song changes, as its recording may come with a file
        if (b) this.fitted.set(f.key, b); else this.fitted.delete(f.key);
        if (b && ![...this.fitted.values()].includes(null)) this.host.fittedReady();
      });
      this.host.track(work);
    }
  }

  /** Forgets recordings whose sound came or went in this browser: load and fit ask for them again. What plays now plays to its end. */
  forget(ids: ReadonlySet<string>) {
    ids.forEach(id => this.buffers.delete(id));
    for (const key of [...this.fitted.keys()]) if (ids.has(sampleOfKey(key))) this.fitted.delete(key);
  }

  /** Whether a recording is decoded and ready to play. */
  ready(id: string) { return !!this.buffers.get(id); }

  /**
   * Plays a piece of a recording on a track: from audio time `when`, `piece.offset` seconds into it, until `until`. One due a little in
   * the past starts now, further into the recording, so that it keeps in time.
   */
  play(trackId: string, piece: AudioPiece, when: number, until: number) {
    const buffer = piece.fitted ? this.fitted.get(piece.fitted.key) : this.buffers.get(piece.sample), into = this.host.into(trackId);
    if (!buffer || !into || until <= when) return;
    const ctx = this.host.ctxOf(), now = ctx.currentTime, late = Math.max(0, now - when), start = when + late, offset = piece.offset + late;
    if (offset >= buffer.duration || start >= until) return;
    const points = gainPoints(piece, { late, length: until - when, offset, rest: buffer.duration - offset });
    if (!points.length) return;
    const source = new AudioBufferSourceNode(ctx, { buffer });
    const gain = new GainNode(ctx, { gain: 0 });
    points.forEach(([secs, g], i) => (i ? gain.gain.linearRampToValueAtTime(g, start + secs) : gain.gain.setValueAtTime(g, start)));
    const end = start + points[points.length - 1][0];
    source.connect(gain).connect(into);
    // On whole frames of audio, counted from where the recording as a whole would begin, so that its pieces stay in step with each other: between two
    // frames the browser interpolates, which takes the top off cymbals and the like
    const { sampleRate } = ctx, frame = Math.round(start * sampleRate), zero = Math.round((start - offset) * sampleRate);
    source.start(frame / sampleRate, Math.max(0, frame - zero) / sampleRate);
    source.stop(end + 0.01);
    const p: Playing = { track: trackId, source, gain, end };
    source.onended = () => { gain.disconnect(); this.playing = this.playing.filter(x => x !== p); };
    this.playing.push(p);
  }

  /** Stops every recording, or those of one track, at audio time t, with a short fade: the song stopped, jumped or looped, or the track plays something else. */
  stopAll(t: number, trackId?: string) {
    for (const p of this.playing) {
      if (p.end <= t || (trackId !== undefined && p.track !== trackId)) continue;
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
