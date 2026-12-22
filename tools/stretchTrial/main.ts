// A page to judge the stretcher by ear (docs/audio-editing-plan.md, phase 3): some bars of an example song and the user's own files, at
// several speeds, beside the same bars played anew at those tempos. See vite.config.ts here for how to build it.
import { renderSong } from '../../src/audio/offline';
import type { Song } from '../../src/core/song';
import { evenMap, stretch } from '../../src/core/stretch';
import { neonHarbour } from '../../src/songs/neonHarbour';

const RATE = 48000;
const SPEEDS = [0.8, 0.9, 1, 1.1, 1.25];
/** The loudest peak that every sound is brought to. */
const PEAK = 0.7;

/** Something to listen to: the recording, and perhaps how to play the same anew at another speed. */
interface Sound { name: string; about: string; load(): Promise<AudioBuffer>; anew?(speed: number): Promise<AudioBuffer> }

/** Four bars of a song, of one track or of all. */
function bars(name: string, about: string, from: number, track?: string): Sound {
  const song = neonHarbour('Trial');
  const at = (speed: number) => {
    const s: Song = { ...song, bpm: song.bpm * speed, tracks: song.tracks.filter(t => !track || t.name === track) };
    return renderSong(s, { from: from * 4, to: from * 4 + 16, tail: 0 }, { sampleRate: RATE });
  };
  return { name, about, load: () => at(1), anew: at };
}

/** Brings a sound to the common peak. */
function level(b: AudioBuffer): AudioBuffer {
  const all = Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));
  const top = all.reduce((m, x) => x.reduce((n, v) => Math.max(n, Math.abs(v)), m), 0);
  if (top > 0) for (const x of all) for (let i = 0; i < x.length; i++) x[i] *= PEAK / top;
  return b;
}

/** A sound at another speed, and how long that took to work out, in milliseconds. */
function stretched(b: AudioBuffer, speed: number): { buf: AudioBuffer; ms: number } {
  const t = performance.now();
  const out = stretch(Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c)), b.sampleRate, evenMap(b.duration, speed), b.duration / speed);
  const buf = new AudioBuffer({ numberOfChannels: out.length, length: out[0].length, sampleRate: b.sampleRate });
  out.forEach((x, c) => buf.copyToChannel(x, c));
  return { buf, ms: performance.now() - t };
}

/** Plays one sound at a time, round and round; the next goes on from the same share of its length if it is the same music. */
class LoopPlayer {
  private ctx?: AudioContext;
  private now?: { src: AudioBufferSourceNode; gain: GainNode; buf: AudioBuffer; began: number; of: string; button: HTMLElement };

  async play(buf: AudioBuffer, of: string, button: HTMLElement) {
    const ctx = this.ctx ??= new AudioContext({ sampleRate: RATE });
    await ctx.resume();
    const old = this.now, t = ctx.currentTime + 0.02;
    const share = old?.of === of ? (((t - old.began) / old.buf.duration) % 1 + 1) % 1 : 0;
    this.stop();
    const src = new AudioBufferSourceNode(ctx, { buffer: buf, loop: true }), gain = new GainNode(ctx, { gain: 0 });
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(1, t + 0.01);
    src.connect(gain).connect(ctx.destination);
    src.start(t, share * buf.duration);
    this.now = { src, gain, buf, began: t - share * buf.duration, of, button };
    button.setAttribute('aria-pressed', 'true');
  }

  stop() {
    if (!this.now || !this.ctx) return;
    const { src, gain, button } = this.now, t = this.ctx.currentTime + 0.02;
    gain.gain.setTargetAtTime(0, t, 0.004);
    src.stop(t + 0.04);
    button.setAttribute('aria-pressed', 'false');
    this.now = undefined;
  }
}

const player = new LoopPlayer();
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = '') => Object.assign(document.createElement(tag), { textContent: text, className: cls });
/** Counts what was pressed, so that a slow sound does not start after a later press. */
let presses = 0;

/** The card of a sound, with its buttons. */
function card(sound: Sound): HTMLElement {
  const box = el('section'), note = el('p', '', 'note'), made = new Map<string, Promise<AudioBuffer>>();
  const keep = (key: string, make: () => Promise<AudioBuffer>) => { if (!made.has(key)) made.set(key, make()); return made.get(key)!; };
  const source = () => keep('source', async () => level(await sound.load()));
  const line = (name: string, kind: string, make: (speed: number) => Promise<AudioBuffer>) => {
    const row = el('div', '', 'line');
    row.append(el('span', name), ...SPEEDS.map(speed => {
      const b = el('button', speed === 1 ? 'Original' : `${Math.round(speed * 100)} %`);
      b.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-label', `${sound.name}, ${name}, ${b.textContent}`);
      b.onclick = async () => {
        const press = ++presses;
        note.textContent = 'Working it out…';
        await new Promise(r => setTimeout(r, 30)); // so that the text shows first
        try {
          const buf = await keep(kind + speed, () => make(speed));
          note.textContent = '';
          if (press === presses) await player.play(buf, sound.name, b);
        } catch (e) { note.textContent = e instanceof Error ? e.message : String(e); }
      };
      return b;
    }));
    return row;
  };
  box.append(el('h2', sound.name), el('p', sound.about));
  box.append(line('Stretched', 's', async speed => (speed === 1 ? source() : stretched(await source(), speed).buf)));
  if (sound.anew) box.append(line('Played anew', 'a', async speed => (speed === 1 ? source() : level(await sound.anew!(speed)))));
  box.append(note);
  return box;
}

document.getElementById('sounds')!.append(...[
  bars('Drum loop', 'Kick, snare, claps and hi-hats.', 60, 'Drums'),
  bars('Bass line', 'Low notes, where a wrong cut is heard as a wobble.', 32, 'Bass'),
  bars('Voice', 'A synthesizer’s voice, with long notes.', 16, 'Voice'),
  bars('Full mix', 'Drums, bass, lead and chords together: the hardest.', 32),
].map(card));
document.getElementById('stop')!.onclick = () => { presses++; player.stop(); };
document.getElementById('file')!.onchange = async e => {
  const input = e.target as HTMLInputElement, file = input.files?.[0], problem = document.getElementById('problem')!;
  if (!file) return;
  problem.textContent = '';
  try {
    const buf = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(await file.arrayBuffer());
    document.getElementById('own')!.prepend(card({ name: file.name, about: `${buf.duration.toFixed(1)} seconds.`, load: async () => buf }));
  } catch { problem.textContent = `“${file.name}” is not a sound this browser can play. Try WAV, MP3, OGG or FLAC.`; }
  input.value = '';
};
/** For measuring in the page's console. */
Object.assign(window, { trial: { stretched, bars } });
