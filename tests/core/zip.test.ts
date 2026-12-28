// ZIP files: checked against the known checksum and by reading back what was written, as an unpacker does.
import { describe, expect, it } from 'vitest';
import { crc32, ZipWriter } from '../../src/core/zip';

const text = (s: string) => new TextEncoder().encode(s);

describe('ZipWriter', () => {
  it('uses the checksum ZIP files do', () => {
    expect(crc32(text('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it('writes a large file, read in pieces, as one read at once', async () => {
    const data = Uint8Array.from({ length: (4 << 20) + 1000 }, (_, i) => i * 7 & 255), at = new Date(2026, 11, 28);
    expect(await new ZipWriter(at).addBlob('a.wav', new Blob([data]))).toEqual(new ZipWriter(at).add('a.wav', data));
  });

  it('writes files that are found again through the list at the end', () => {
    const files = [['01-bass.wav', 'boom'], ['02-jäätelö.wav', 'tinkle tinkle']], zip = new ZipWriter(new Date(2026, 11, 21, 15, 30, 10));
    const all = Uint8Array.from(files.flatMap(([name, data]) => [...zip.add(name, text(data)), ...text(data)]).concat([...zip.finish()]));
    const v = new DataView(all.buffer), read = (at: number, n: number) => new TextDecoder().decode(all.slice(at, at + n)), end = all.length - 22;
    expect([v.getUint32(end, true), v.getUint16(end + 10, true)]).toEqual([0x06054b50, 2]);
    let at = v.getUint32(end + 16, true);
    expect(at + v.getUint32(end + 12, true)).toBe(end);
    for (const [name, data] of files) {
      expect(v.getUint32(at, true)).toBe(0x02014b50);
      const size = v.getUint32(at + 24, true), title = v.getUint16(at + 28, true), head = v.getUint32(at + 42, true);
      expect(read(at + 46, title)).toBe(name);
      expect(v.getUint32(head, true)).toBe(0x04034b50);
      const from = head + 30 + v.getUint16(head + 26, true);
      expect(read(from, size)).toBe(data);
      expect([v.getUint32(head + 14, true), v.getUint32(at + 16, true)]).toEqual([crc32(text(data)), crc32(text(data))]);
      const date = v.getUint16(at + 14, true);
      expect([1980 + (date >> 9), date >> 5 & 15, date & 31]).toEqual([2026, 12, 21]);
      at += 46 + title;
    }
    expect(at).toBe(end);
  });
});
