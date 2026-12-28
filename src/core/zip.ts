// ZIP files, for saving several files as one. What goes in is stored as it is: sound hardly gets smaller by packing.

/** The most bytes a ZIP file of the plain kind holds. */
const MOST = 0xffffffff;
/** Names in UTF-8, and the version of the format a reader has to know. */
const UTF8 = 0x0800, VERSION = 20;

/** How much of a large file is read at a time, in bytes. */
const PIECE = 4 << 20;

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});

/** The checksum ZIP files keep of each file. before: that of the bytes that came before these, for a file read in pieces. */
export function crc32(data: Uint8Array, before = 0): number {
  let c = before ^ 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Numbers as little-endian bytes, each given with how many it takes: 2 or 4. */
function bytes(...fields: [value: number, size: 2 | 4][]): Uint8Array {
  const out = new Uint8Array(fields.reduce((n, f) => n + f[1], 0)), view = new DataView(out.buffer);
  let at = 0;
  for (const [value, size] of fields) {
    if (size === 2) view.setUint16(at, value, true); else view.setUint32(at, value, true);
    at += size;
  }
  return out;
}

const joined = (parts: readonly Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};

/**
 * Writes a ZIP file piece by piece, so that the files in it need not all be in memory at once: the bytes of add() go right
 * before each file's own, and those of finish() at the end.
 */
export class ZipWriter {
  private readonly directory: Uint8Array[] = [];
  private size = 0;
  private readonly time: number;
  private readonly date: number;

  /** made: the time the files in it are dated. */
  constructor(made: Date) {
    this.time = made.getHours() << 11 | made.getMinutes() << 5 | made.getSeconds() >> 1;
    this.date = Math.max(0, made.getFullYear() - 1980) << 9 | made.getMonth() + 1 << 5 | made.getDate();
  }

  /** What comes before a file's bytes. */
  add(name: string, data: Uint8Array): Uint8Array { return this.entry(name, data.length, crc32(data)); }

  /** The same for a large file, which is read a piece at a time. */
  async addBlob(name: string, file: Blob): Promise<Uint8Array> {
    let crc = 0;
    for (let at = 0; at < file.size; at += PIECE) crc = crc32(new Uint8Array(await file.slice(at, at + PIECE).arrayBuffer()), crc);
    return this.entry(name, file.size, crc);
  }

  private entry(name: string, length: number, crc: number): Uint8Array {
    const title = new TextEncoder().encode(name), at = this.size;
    const about = bytes([VERSION, 2], [UTF8, 2], [0, 2], [this.time, 2], [this.date, 2], [crc, 4], [length, 4], [length, 4], [title.length, 2], [0, 2]);
    const head = joined([bytes([0x04034b50, 4]), about, title]);
    this.size += head.length + length;
    if (this.size > MOST) throw new Error('The files are too large for one ZIP file.');
    this.directory.push(joined([bytes([0x02014b50, 4], [VERSION, 2]), about, bytes([0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), title]));
    return head;
  }

  /** What comes after the last file. */
  finish(): Uint8Array {
    const list = joined(this.directory), n = this.directory.length;
    return joined([list, bytes([0x06054b50, 4], [0, 2], [0, 2], [n, 2], [n, 2], [list.length, 4], [this.size, 4], [0, 2])]);
  }
}

/**
 * The files in a ZIP file as ZipWriter makes them, by name, each read and checked when asked for. Rejects if it is no such file; so does
 * reading a file in it that is damaged or packed.
 */
export async function readZip(file: Blob): Promise<Map<string, () => Promise<ArrayBuffer>>> {
  const view = async (from: number, to: number) => new DataView(await file.slice(from, to).arrayBuffer());
  const bad = () => new Error('Not a ZIP file, or a damaged one.');
  if (file.size < 22) throw bad();
  const end = await view(file.size - 22, file.size);
  if (end.getUint32(0, true) !== 0x06054b50) throw bad();
  const n = end.getUint16(10, true), size = end.getUint32(12, true), from = end.getUint32(16, true);
  if (from + size > file.size) throw bad();
  const list = await view(from, from + size), out = new Map<string, () => Promise<ArrayBuffer>>();
  for (let i = 0, at = 0; i < n; i++) {
    if (at + 46 > size || list.getUint32(at, true) !== 0x02014b50) throw bad();
    const packed = list.getUint16(at + 10, true), crc = list.getUint32(at + 16, true), length = list.getUint32(at + 24, true), head = list.getUint32(at + 42, true);
    const title = list.getUint16(at + 28, true);
    if (at + 46 + title > size) throw bad();
    out.set(new TextDecoder().decode(new Uint8Array(list.buffer, at + 46, title)), async () => {
      const about = await view(head, head + 30);
      if (packed || about.byteLength < 30) throw bad();
      const start = head + 30 + about.getUint16(26, true) + about.getUint16(28, true), data = await file.slice(start, start + length).arrayBuffer();
      if (data.byteLength !== length || crc32(new Uint8Array(data)) !== crc) throw bad();
      return data;
    });
    at += 46 + title + list.getUint16(at + 30, true) + list.getUint16(at + 32, true);
  }
  return out;
}
