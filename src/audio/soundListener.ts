// Listens to the microphone until someone begins to play or sing, whether the song plays or stands still, with the metronome or without. What was heard is
// kept for a while, so that the recording that starts then has the beginning too. The rules are in core/soundStart.ts.
import { barAt } from '../core/bars';
import { tempoAt } from '../core/songTime';
import { clickHeard, joinSong, SoundStart, type ClickPlace, type Joined } from '../core/soundStart';
import type { Metronome } from './metronome';
import { MicTap, type Chunk } from './micTap';
import type { HeardBefore } from './micTake';
import type { TakeRecorder } from './takeRecorder';
import type { Transport } from './transport';

/** Frames in each level that is looked at: about 10 ms, an eighth of a chunk. */
const STEP = 512;
/** How long what was heard is kept, in seconds: a slow bar and its beginning. */
const KEPT = 8;
/** How much before its beginning a sound is recorded, in seconds. */
const MARGIN = 0.05;
/** How long the app's own sound is taken to be heard in a room, and how far the delays may be off, in seconds. */
const RINGS = 0.25, OFF = 0.03;

/** How loud some sound is (RMS), without what a microphone is off its middle by. */
function levelOf(x: Float32Array): number {
  let sum = 0, squares = 0;
  for (const v of x) { sum += v; squares += v * v; }
  return Math.sqrt(Math.max(0, squares / x.length - (sum / x.length) ** 2));
}

/** What a recording that starts by itself goes on with: what was heard until now, and how the song joins in, if it stood still. */
export interface HeardStart { heard: HeardBefore; join?: Joined }

/** What the listener needs of the engine. */
export interface ListenerParts {
  takes: Pick<TakeRecorder, 'tap'>; metronome: Pick<Metronome, 'placeAt' | 'clicksAlong'>; transport: Transport;
  /** Where all that the app plays comes together, which the microphone may hear from the speakers. */
  output(): AudioNode;
}

/** Waits for someone to begin. */
export class SoundListener {
  constructor(private readonly parts: ListenerParts) {}

  /** The beat at a time, of the song or of the metronome alone; undefined with neither. */
  private placeAt(t: number): ClickPlace | undefined {
    const { metronome, transport } = this.parts;
    if (!transport.playing) return metronome.placeAt(t);
    const beat = transport.beatOf(t), bar = barAt(transport.bars, beat);
    return { beat: beat - bar.start, bar: bar.length, bpm: tempoAt(transport.tempo, beat) };
  }

  /** The time of the click heard at a time, with that beat then, if one is. */
  private clickAt(t: number, place: ClickPlace | undefined): number | undefined {
    const { metronome, transport } = this.parts;
    return place && (metronome.clicksAlong || !transport.playing) ? clickHeard(t, place) : undefined;
  }

  /** How the song joins in with a sound that began at time t, so that it goes on as the metronome has counted, or with that sound on the first beat if there is none. */
  join(t: number): Joined {
    const { metronome, transport } = this.parts, song = { ...transport.tempo, ...transport.bars };
    return joinSong(song, transport.position(), t, metronome.placeAt(t) ?? { beat: 0, bar: barAt(song, transport.position()).length, bpm: transport.bpm });
  }

  /**
   * Calls then once someone begins, with the microphone opened before (see TakeRecorder.open); if that returns false it goes on listening.
   * quiet: how long it must have been quiet before, in seconds. Returns a function that stops listening, or undefined if there is no microphone.
   */
  listen(quiet: number, then: (s: HeardStart) => boolean): (() => void) | undefined {
    const { takes, transport } = this.parts, from = takes.tap();
    if (!from) return undefined;
    const { tap, delay } = from, { sampleRate: rate } = tap.ctx, own = new MicTap(tap.ctx, this.parts.output());
    let sound = new SoundStart(quiet), chunks: Chunk[] = [], played: { t: number; level: number }[] = [], on = true;
    const levels = function* ({ t, data }: Chunk) { for (let i = 0; i + STEP / 2 <= data.length; i += STEP) yield { t: t + i / rate, level: levelOf(data.subarray(i, i + STEP)) }; };
    own.listen(c => { played = [...played.filter(x => x.t > c.t - 2), ...levels(c)]; });
    tap.listen(chunk => {
      chunks = [...chunks.filter(c => c.t > chunk.t - KEPT), chunk];
      const own0 = played.filter(x => x.t > chunk.t - delay - RINGS);
      for (const x of levels(chunk)) {
        const t = x.t - delay, place = this.placeAt(t);
        if (place && place.beat < 0) continue;
        const leaks = own0.reduce((most, o) => (o.t > t - RINGS && o.t < t + OFF ? Math.max(most, o.level) : most), 0);
        const began = sound.add(t, x.level, { click: this.clickAt(t, place), song: leaks });
        if (began === undefined) continue;
        on = false; // the recording has the microphone from here on
        const join = transport.playing ? undefined : this.join(began);
        if (then({ heard: { tap, chunks, ...(join ? { from: join.from } : { after: began - MARGIN }) }, join })) { own.close(); return; }
        on = true;
        sound = new SoundStart(quiet);
      }
    });
    return () => { if (!on) return; on = false; tap.close(); own.close(); };
  }
}
