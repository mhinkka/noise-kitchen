// Backups: everything goes out and comes back the same, and what is no backup is refused.
import { describe, expect, it } from 'vitest';
import { backupSummary, readBackup, writeBackup, type BackupContents } from '../../src/core/backup';
import { ZipWriter } from '../../src/core/zip';

const contents = (): BackupContents => ({
  made: new Date('2026-12-22T10:00:00Z'),
  local: { 'modsynth.song.v1': '{"a":"jäätelö"}', 'modsynth.songs.v1': '[{},{}]', 'modsynth.subs.v1': '[1,2]', 'modsynth.library.v1': '[1]', 'modsynth.zoom.v1': 'not json' },
  kept: {
    samples: new Map([['smp-a', { name: 'Kick', bytes: Uint8Array.of(1, 2, 255).buffer }], ['smp-b', { name: 'Tyhjä', bytes: new ArrayBuffer(0) }]]),
    attached: new Map([['x.txt', { kind: 'text', text: 'hi' }]]),
  },
});

describe('a backup', () => {
  it('brings everything back as it was', async () => {
    const back = await readBackup(writeBackup(contents())), was = contents();
    expect([back.made, back.local]).toEqual([was.made, was.local]);
    expect(back.kept.attached).toEqual(was.kept.attached);
    const kick = back.kept.samples.get('smp-a') as { name: string; bytes: ArrayBuffer };
    expect([kick.name, [...new Uint8Array(kick.bytes)], back.kept.samples.size]).toEqual(['Kick', [1, 2, 255], 2]);
  });

  it('says what it holds', () => {
    expect(backupSummary(contents())).toBe('the open song, 2 saved songs, 1 saved instrument, 2 saved sub-patches, 2 samples and your settings');
    expect(backupSummary({ local: {}, kept: {} })).toBe('your settings');
  });

  it('leaves out keys that are not the app’s', async () => {
    const back = await readBackup(writeBackup({ ...contents(), local: { other: 'x', 'modsynth.a.v1': 'y' } }));
    expect(back.local).toEqual({ 'modsynth.a.v1': 'y' });
  });

  it('refuses other files, cut ones and damaged ones', async () => {
    const good = new Uint8Array(await writeBackup(contents()).arrayBuffer()), wrong = good.slice();
    // The first sample's bytes, after its head of 30 bytes and its name “samples/1”
    wrong[39] ^= 1;
    const zip = new ZipWriter(new Date()), other = new Blob([zip.add('a.txt', new Uint8Array(1)) as BlobPart, new Uint8Array(1), zip.finish() as BlobPart]);
    for (const f of [new Blob([]), new Blob(['hello, this is a long enough text']), new Blob([good.slice(0, -5)]), new Blob([wrong]), other]) {
      await expect(readBackup(f)).rejects.toThrow('not a backup');
    }
  });
});
