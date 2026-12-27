// Writes Standard MIDI Files: tracks of events into bytes, the reverse of core/midiFile.ts. It knows nothing of songs;
// core/midiExport.ts makes the tracks.
import type { MidiEvent, MidiFile, MidiText } from './midiFile';

/** The meta events written here. */
const LYRIC = 0x05, NAME = 0x03, END = 0x2f, TEMPO = 0x51, METER = 0x58, KEY = 0x59;
/** The meta events of the kinds of text. */
const TEXTS: Record<MidiText['kind'], number> = { text: 0x01, copyright: 0x02, instrument: 0x04, marker: 0x06 };
/** What the other two bytes of a meter say: a metronome click every quarter note, and 32nd notes to a quarter. */
const CLICK = 24, THIRTY_SECONDS = 8;
/** The pitch wheel's middle, and the furthest it goes. */
const WHEEL_MIDDLE = 8192, WHEEL_MOST = 16383;

/** A big-endian number of so many bytes. */
const big = (n: number, bytes: number) => Array.from({ length: bytes }, (_, i) => Math.floor(n / 256 ** (bytes - 1 - i)) % 256);

/** A number of any length, seven bits to a byte. */
function varying(n: number): number[] {
  const out = [n % 128];
  while ((n = Math.floor(n / 128))) out.unshift(n % 128 + 128);
  return out;
}

/** Adds items one by one, as a long list cannot be spread into a call. */
function append(to: number[], items: Iterable<number>) { for (const x of items) to.push(x); }

const meta = (type: number, data: ArrayLike<number>) => [0xff, type, ...varying(data.length), ...Array.from(data)];

/** The bytes of an event, without its time. */
function bytesOf(e: MidiEvent): number[] {
  switch (e.kind) {
    case 'tempo': return meta(TEMPO, big(Math.round(60e6 / e.bpm), 3));
    case 'meter': return meta(METER, [e.beats, Math.round(Math.log2(e.unit)), CLICK, THIRTY_SECONDS]);
    case 'on': return [0x90 | e.channel, e.pitch, e.vel];
    case 'off': return [0x80 | e.channel, e.pitch, 0];
    case 'control': return [0xb0 | e.channel, e.control, e.value];
    case 'program': return [0xc0 | e.channel, e.program];
    case 'bend': {
      const v = Math.max(0, Math.min(WHEEL_MOST, Math.round((e.value + 1) * WHEEL_MIDDLE)));
      return [0xe0 | e.channel, v % 128, v >> 7];
    }
  }
}

const chunk = (tag: string, data: readonly number[]) => [[...tag].map(c => c.charCodeAt(0)), big(data.length, 4), data];

/** A file as bytes: format 1, with every track in a chunk of its own. The events and the texts of a track must be in order, on channels 0–15. */
export function writeMidiFile(file: MidiFile): Uint8Array {
  const out: number[] = [];
  const put = (parts: readonly (readonly number[])[]) => { for (const p of parts) append(out, p); };
  put(chunk('MThd', [...big(1, 2), ...big(file.tracks.length, 2), ...big(file.ticksPerBeat, 2)]));
  for (const [i, { name, texts: plain = [], words = [], events, end }] of file.tracks.entries()) {
    // Those of a karaoke file are among its texts
    const texts = [...plain.map(t => ({ tick: t.tick, type: TEXTS[t.kind], text: t.text })), ...words.filter(w => w.kind === 'lyric').map(w => ({ tick: w.tick, type: LYRIC, text: w.text }))].sort((a, b) => a.tick - b.tick);
    const data: number[] = [];
    let last = 0;
    const add = (tick: number, bytes: readonly number[]) => { append(data, varying(tick - last)); append(data, bytes); last = tick; };
    if (name) add(0, meta(NAME, new TextEncoder().encode(name)));
    // The key it starts in, and those that follow at their places
    const keys = i ? [] : [...(file.key ? [{ tick: 0, ...file.key }] : []), ...(file.keys ?? []).filter(k => k.tick > 0)];
    let said = 0, keyed = 0;
    const sign = (tick: number) => { for (; keyed < keys.length && keys[keyed].tick <= tick; keyed++) add(keys[keyed].tick, meta(KEY, [keys[keyed].sharps & 255, keys[keyed].minor ? 1 : 0])); };
    sign(0);
    /** Writes the texts and the keys up to a tick. */
    const say = (tick: number) => {
      for (; said < texts.length && texts[said].tick <= tick; said++) { sign(texts[said].tick); add(texts[said].tick, meta(texts[said].type, new TextEncoder().encode(texts[said].text))); }
      sign(tick);
    };
    for (const e of events) { say(e.tick); add(e.tick, bytesOf(e)); }
    say(Infinity);
    add(Math.max(last, end), meta(END, []));
    put(chunk('MTrk', data));
  }
  return Uint8Array.from(out);
}
