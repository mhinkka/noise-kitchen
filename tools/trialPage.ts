// What the listening pages of tools/ share, where a way of changing sounds is judged by ear: cards of sounds with buttons, one for each change, which play
// round and round and go on from the same place when another is pressed; and the user's own files.
import './trialPage.css';

export const RATE = 48000;
/** The loudest peak that every sound is brought to. */
const PEAK = 0.7;

/** Something to listen to. rows: ways of making the changes, each with what it makes of one of them, by its number, or undefined where it has none; changes: its buttons, where they are not those of the page. */
export interface Sound { name: string; about: string; changes?: readonly string[]; rows: readonly { name: string; make(change: number): Promise<AudioBuffer> | undefined }[] }

/** Brings a sound to the common peak. */
export function level(b: AudioBuffer): AudioBuffer {
  const all = Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));
  const top = all.reduce((m, x) => x.reduce((n, v) => Math.max(n, Math.abs(v)), m), 0);
  if (top > 0) for (const x of all) for (let i = 0; i < x.length; i++) x[i] *= PEAK / top;
  return b;
}

/** A sound changed by a function of its channels, and how long that took to work out, in milliseconds. */
export function changed(b: AudioBuffer, change: (channels: Float32Array[]) => Float32Array[]): { buf: AudioBuffer; ms: number } {
  const t = performance.now(), out = change(Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c)));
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
function card(sound: Sound, usual: readonly string[]): HTMLElement {
  const changes = sound.changes ?? usual;
  const box = el('section'), note = el('p', '', 'note'), made = new Map<string, Promise<AudioBuffer>>();
  const line = ({ name, make }: Sound['rows'][number]) => {
    const row = el('div', '', 'line');
    row.style.setProperty('--columns', String(changes.length));
    row.append(el('span', name), ...changes.map((text, i) => {
      const b = el('button', text), key = `${name} ${i}`;
      b.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-label', `${sound.name}, ${name}, ${text}`);
      b.onclick = async () => {
        const press = ++presses;
        note.textContent = 'Working it out…';
        await new Promise(r => setTimeout(r, 30)); // so that the text shows first
        try {
          if (!made.has(key)) { const m = make(i); if (m) made.set(key, m); }
          const buf = await made.get(key);
          note.textContent = buf ? '' : 'There is none of this.';
          if (buf && press === presses) await player.play(buf, sound.name, b);
        } catch (e) { note.textContent = e instanceof Error ? e.message : String(e); }
      };
      return b;
    }));
    return row;
  };
  box.append(el('h2', sound.name), el('p', sound.about), ...sound.rows.map(line), note);
  return box;
}

/** Fills the page: its sounds, the button that stops, and the user's own files where `own` makes a sound of them. changes: the buttons of a row. */
export function showTrial(changes: readonly string[], sounds: readonly Sound[], own?: { changes: readonly string[]; sound(name: string, about: string, buf: AudioBuffer): Sound }) {
  document.getElementById('sounds')!.append(...sounds.map(s => card(s, changes)));
  document.getElementById('stop')!.onclick = () => { presses++; player.stop(); };
  if (own) document.getElementById('file')!.onchange = async e => {
    const input = e.target as HTMLInputElement, file = input.files?.[0], problem = document.getElementById('problem')!;
    if (!file) return;
    problem.textContent = '';
    try {
      const buf = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(await file.arrayBuffer());
      document.getElementById('own')!.prepend(card(own.sound(file.name, `${buf.duration.toFixed(1)} seconds.`, buf), own.changes));
    } catch { problem.textContent = `“${file.name}” is not a sound this browser can play. Try WAV, MP3, OGG or FLAC.`; }
    input.value = '';
  };
}
