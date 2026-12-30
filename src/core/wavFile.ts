// Plain WAV files: their header, writing 16-bit ones, and reading them sample by sample. Browsers can decode them too, but turn them to the
// app's own sample rate as they do, which moves the ends of a loop. Also the root note and loop a file may name (its "smpl" chunk). Pure rules.

/** A part of a sound that repeats, in samples of its file: from the first in it to the first after it. both: forwards and backwards in turn. */
export interface Loop { from: number; to: number; kind: 'forward' | 'both' }

/** The sound of a WAV file, each channel from −1 to 1. root: the MIDI note it was made at; frame: how long each wave is in a file of a wavetable, where it says so. */
export interface WavSound { rate: number; channels: Float32Array[]; loop?: Loop; root?: number; frame?: number }

/** The size of the header below, in bytes. */
const HEADER = 44;
/** The size of a "smpl" chunk's own fields, and of each loop in it. */
const SMPL = 36, SMPL_LOOP = 24;

/** The first 44 bytes of a WAV file with dataBytes of sound after them, and extra bytes of other chunks at the end. */
export function wavHeader(o: { channels: number; rate: number; bits: number; float?: boolean }, dataBytes: number, extra = 0): ArrayBuffer {
  const h = new DataView(new ArrayBuffer(HEADER)), frame = (o.channels * o.bits) / 8;
  const tag = (at: number, s: string) => { for (let i = 0; i < 4; i++) h.setUint8(at + i, s.charCodeAt(i)); };
  tag(0, 'RIFF'); h.setUint32(4, HEADER - 8 + dataBytes + extra, true); tag(8, 'WAVE');
  tag(12, 'fmt '); h.setUint32(16, 16, true);
  h.setUint16(20, o.float ? 3 : 1, true); // 3 = IEEE float, 1 = integer PCM
  h.setUint16(22, o.channels, true); h.setUint32(24, o.rate, true);
  h.setUint32(28, o.rate * frame, true); h.setUint16(32, frame, true); h.setUint16(34, o.bits, true);
  tag(36, 'data'); h.setUint32(40, dataBytes, true);
  return h.buffer as ArrayBuffer;
}

/** A channel as the whole numbers of a 16-bit file. peak: what is full scale. */
export const toPcm = (channel: Float32Array, peak = 1): Int16Array => Int16Array.from(channel, v => Math.round(Math.max(-1, Math.min(1, v / peak)) * 32767));

/** A 16-bit WAV file of whole numbers from −32768 to 32767, one array for each channel. */
export function writeWav(channels: readonly Int16Array[], rate: number, { loop, root }: { loop?: Loop; root?: number } = {}): ArrayBuffer {
  const n = channels[0].length, data = n * channels.length * 2, smpl = loop || root !== undefined ? 8 + SMPL + (loop ? SMPL_LOOP : 0) : 0;
  const out = new Uint8Array(HEADER + data + smpl), v = new DataView(out.buffer);
  out.set(new Uint8Array(wavHeader({ channels: channels.length, rate, bits: 16 }, data, smpl)));
  let at = HEADER;
  for (let i = 0; i < n; i++) for (const c of channels) { v.setInt16(at, c[i], true); at += 2; }
  if (smpl) {
    const words = [0, 0, Math.round(1e9 / rate), root ?? 60, 0, 0, 0, loop ? 1 : 0, 0, ...(loop ? [0, loop.kind === 'both' ? 1 : 0, loop.from, loop.to - 1, 0, 0] : [])];
    [...'smpl'].forEach((ch, i) => v.setUint8(at + i, ch.charCodeAt(0)));
    [smpl - 8, ...words].forEach((w, i) => v.setUint32(at + 4 + 4 * i, w, true));
  }
  return out.buffer;
}

/** Numbers for the `clm ` chunk, by which programs tell that a file is a wavetable and how long its frames are. No description of it was published: this is the form it is found in. */
const frameText = (size: number) => `<!>${size} 10000000 wavetable`.padEnd(48);

/** A file of a wavetable: numbers as they are, of frames one after another, each `size` long. */
export function writeFrames(samples: Float32Array, size: number, rate = 44100): ArrayBuffer {
  const data = samples.length * 4, text = frameText(size), out = new Uint8Array(HEADER + data + 8 + text.length), v = new DataView(out.buffer);
  out.set(new Uint8Array(wavHeader({ channels: 1, rate, bits: 32, float: true }, data, 8 + text.length)));
  samples.forEach((x, i) => v.setFloat32(HEADER + 4 * i, x, true));
  out.set([...`clm ____${text}`].map(c => c.charCodeAt(0)), HEADER + data);
  v.setUint32(HEADER + data + 4, text.length, true);
  return out.buffer;
}

/** How to read one number of a format, or undefined for a format not read here. */
function reader(v: DataView, format: number, bits: number): ((at: number) => number) | undefined {
  if (format === 3) return bits === 32 ? at => v.getFloat32(at, true) : bits === 64 ? at => v.getFloat64(at, true) : undefined;
  if (format !== 1) return undefined;
  switch (bits) {
    case 8: return at => (v.getUint8(at) - 128) / 128;
    case 16: return at => v.getInt16(at, true) / 32768;
    case 24: return at => (v.getUint16(at, true) + v.getInt8(at + 2) * 65536) / 8388608;
    case 32: return at => v.getInt32(at, true) / 2147483648;
    default: return undefined;
  }
}

/** The chunks of a WAV file: the name of each, where it begins and how long it is, no further than the file goes. Undefined for anything else. */
function chunksOf(v: DataView): { id: string; at: number; bytes: number }[] | undefined {
  const size = v.byteLength, out: { id: string; at: number; bytes: number }[] = [];
  const text = (at: number) => (at + 4 > size ? '' : String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3)));
  if (text(0) !== 'RIFF' || text(8) !== 'WAVE') return undefined;
  for (let at = 12; at + 8 <= size;) {
    const said = v.getUint32(at + 4, true);
    out.push({ id: text(at), at: at + 8, bytes: Math.min(said, size - at - 8) });
    at += 8 + said + (said % 2);
  }
  return out;
}

/** A part of a WAV file as a file of its own, every number in it as it was, and which seconds of the whole it holds, as it begins and ends with a frame. Null for anything else than a WAV file. */
export function cutWav(bytes: ArrayBuffer, from: number, to: number): { bytes: ArrayBuffer; from: number; to: number } | null {
  const v = new DataView(bytes), chunks = chunksOf(v), format = chunks?.find(c => c.id === 'fmt ' && c.bytes >= 16), data = chunks?.find(c => c.id === 'data');
  if (!format || !data) return null;
  const rate = v.getUint32(format.at + 4, true), frame = v.getUint16(format.at + 12, true);
  if (!rate || !frame) return null;
  const count = Math.floor(data.bytes / frame), first = Math.max(0, Math.floor(from * rate)), last = Math.min(count, Math.ceil(to * rate));
  if (last <= first) return null;
  const length = (last - first) * frame, head = 12 + 8 + format.bytes + (format.bytes % 2) + 8, out = new Uint8Array(head + length + (length % 2)), w = new DataView(out.buffer);
  out.set(new Uint8Array(bytes, 0, 12));
  w.setUint32(4, out.length - 8, true);
  out.set(new Uint8Array(bytes, format.at - 8, 8 + format.bytes), 12);
  out.set([...'data'].map(c => c.charCodeAt(0)), head - 8);
  w.setUint32(head - 4, length, true);
  out.set(new Uint8Array(bytes, data.at + first * frame, length), head);
  return { bytes: out.buffer, from: first / rate, to: last / rate };
}

/** Reads a WAV file. Null for anything else, and for one whose sound is packed in a way not read here, which the browser may still decode. */
export function readWav(bytes: ArrayBuffer): WavSound | null {
  const v = new DataView(bytes), chunks = chunksOf(v);
  if (!chunks) return null;
  let format = 0, count = 0, rate = 0, bits = 0, data: { at: number; bytes: number } | undefined, loop: Loop | undefined, root: number | undefined, frame = 0;
  for (const { id, at: body, bytes: len } of chunks) {
    if (id === 'fmt ' && len >= 16) {
      format = v.getUint16(body, true); count = v.getUint16(body + 2, true); rate = v.getUint32(body + 4, true); bits = v.getUint16(body + 14, true);
      if (format === 0xfffe && len >= 26) format = v.getUint16(body + 24, true); // the "extensible" form names the real one further on
    } else if (id === 'data') data = { at: body, bytes: len };
    else if (id === 'clm ') frame = Number(/^<!>(\d{2,5})\b/.exec(String.fromCharCode(...new Uint8Array(bytes, body, Math.min(len, 16))))?.[1] ?? 0);
    else if (id === 'smpl' && len >= SMPL) {
      const note = v.getUint32(body + 12, true);
      if (note > 0 && note < 128) root = note; // many programs write 0 for "not known"
      if (v.getUint32(body + 28, true) > 0 && len >= SMPL + SMPL_LOOP) {
        const kind = v.getUint32(body + SMPL + 4, true);
        loop = { from: v.getUint32(body + SMPL + 8, true), to: v.getUint32(body + SMPL + 12, true) + 1, kind: kind === 1 ? 'both' : 'forward' };
      }
    }
  }
  const read = reader(v, format, bits), step = bits / 8;
  if (!data || !read || !count || !rate) return null;
  const n = Math.floor(data.bytes / (step * count)), start = data.at;
  if (!n) return null;
  const channels = Array.from({ length: count }, (_, c) => Float32Array.from({ length: n }, (_x, i) => read(start + (i * count + c) * step)));
  const out: WavSound = { rate, channels };
  if (loop && loop.from < loop.to && loop.to <= n) out.loop = loop;
  if (root !== undefined) out.root = root;
  if (frame) out.frame = frame;
  return out;
}
