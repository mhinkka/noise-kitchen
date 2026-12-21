// ZIP files, for saving several files as one. What goes in is stored as it is: sound hardly gets smaller by packing.

/** The most bytes a ZIP file of the plain kind holds. */
const MOST = 0xffffffff;
/** Names in UTF-8, and the version of the format a reader has to know. */
const UTF8 = 0x0800, VERSION = 20;

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});

/** The checksum ZIP files keep of each file. */
export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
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
  add(name: string, data: Uint8Array): Uint8Array {
    const title = new TextEncoder().encode(name), crc = crc32(data), at = this.size;
    const about = bytes([VERSION, 2], [UTF8, 2], [0, 2], [this.time, 2], [this.date, 2], [crc, 4], [data.length, 4], [data.length, 4], [title.length, 2], [0, 2]);
    const head = joined([bytes([0x04034b50, 4]), about, title]);
    this.size += head.length + data.length;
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
