// Plain WAV files: their header, writing 16-bit ones, and reading them sample by sample. Browsers can decode them too, but turn them to the
// app's own sample rate as they do, which moves the ends of a loop. Also the root note and loop a file may name (its "smpl" chunk). Pure rules.

/** A part of a sound that repeats, in samples of its file: from the first in it to the first after it. both: forwards and backwards in turn. */
export interface Loop { from: number; to: number; kind: 'forward' | 'both' }

/** The sound of a WAV file, each channel from −1 to 1. root: the MIDI note it was made at. */
export interface WavSound { rate: number; channels: Float32Array[]; loop?: Loop; root?: number }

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

/** Reads a WAV file. Null for anything else, and for one whose sound is packed in a way not read here, which the browser may still decode. */
export function readWav(bytes: ArrayBuffer): WavSound | null {
  const v = new DataView(bytes), size = v.byteLength;
  const text = (at: number) => (at + 4 > size ? '' : String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3)));
  if (text(0) !== 'RIFF' || text(8) !== 'WAVE') return null;
  let format = 0, count = 0, rate = 0, bits = 0, data: { at: number; bytes: number } | undefined, loop: Loop | undefined, root: number | undefined;
  for (let at = 12; at + 8 <= size;) {
    const id = text(at), body = at + 8, left = size - body, said = v.getUint32(at + 4, true), len = Math.min(said, left);
    if (id === 'fmt ' && len >= 16) {
      format = v.getUint16(body, true); count = v.getUint16(body + 2, true); rate = v.getUint32(body + 4, true); bits = v.getUint16(body + 14, true);
      if (format === 0xfffe && len >= 26) format = v.getUint16(body + 24, true); // the "extensible" form names the real one further on
    } else if (id === 'data') data = { at: body, bytes: len };
    else if (id === 'smpl' && len >= SMPL) {
      const note = v.getUint32(body + 12, true);
      if (note > 0 && note < 128) root = note; // many programs write 0 for "not known"
      if (v.getUint32(body + 28, true) > 0 && len >= SMPL + SMPL_LOOP) {
        const kind = v.getUint32(body + SMPL + 4, true);
        loop = { from: v.getUint32(body + SMPL + 8, true), to: v.getUint32(body + SMPL + 12, true) + 1, kind: kind === 1 ? 'both' : 'forward' };
      }
    }
    at = body + said + (said % 2);
  }
  const read = reader(v, format, bits), step = bits / 8;
  if (!data || !read || !count || !rate) return null;
  const n = Math.floor(data.bytes / (step * count)), start = data.at;
  if (!n) return null;
  const channels = Array.from({ length: count }, (_, c) => Float32Array.from({ length: n }, (_x, i) => read(start + (i * count + c) * step)));
  const out: WavSound = { rate, channels };
  if (loop && loop.from < loop.to && loop.to <= n) out.loop = loop;
  if (root !== undefined) out.root = root;
  return out;
}
