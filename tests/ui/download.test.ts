// Saving files in an artifact, which refuses some kinds of files: those go into a ZIP file.
import { beforeEach, expect, it, vi } from 'vitest';
import { readBackup, writeBackup } from '../../src/core/backup';
import { readZip } from '../../src/core/zip';

let saved: { filename: string; data: string | Blob }[];
/** Saves in an artifact that takes these endings, and otherwise says no with a code. */
async function saver(takes: RegExp, code = 'rejected_extension') {
  vi.resetModules();
  saved = [];
  const save = async (o: (typeof saved)[number]) => { if (!takes.test(o.filename)) throw { code }; saved.push(o); };
  vi.stubGlobal('window', { claude: { use: async () => ({ save }) } });
  return (await import('../../src/ui/download')).saveFile;
}
beforeEach(() => { vi.unstubAllGlobals(); });

it('saves a file that is taken as it is', async () => {
  expect(await (await saver(/json$/))('a.json', '{}')).toBe('a.json');
  expect(saved).toEqual([{ filename: 'a.json', data: '{}' }]);
});

it('puts a refused file into a ZIP file', async () => {
  expect(await (await saver(/zip$/))('a.wav', new Blob(['sound']))).toBe('a.wav.zip');
  const files = await readZip(saved[0].data as Blob);
  expect(new TextDecoder().decode(await files.get('a.wav')!())).toBe('sound');
});

it('leaves a backup, which is a ZIP file already, as it is', async () => {
  const all = { made: new Date(0), local: { 'modsynth.a.v1': 'x' }, kept: {} };
  expect(await (await saver(/zip$/))('b.nkbackup', writeBackup(all))).toBe('b.nkbackup.zip');
  expect(await readBackup(saved[0].data as Blob)).toEqual(all);
});

it('does not ask again when the user says no', async () => {
  await expect((await saver(/none/, 'declined'))('a.wav', 'x')).rejects.toEqual({ code: 'declined' });
});
