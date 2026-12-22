// Keeping a tracker module's samples: in a category of the song's name, and each only once. Without IndexedDB, so in memory only.
import { beforeEach, expect, it, vi } from 'vitest';
import { listSamples, setSamples, storedSample } from '../../src/audio/samples';
import type { TrackerModule } from '../../src/core/tracker/module';
import { readTracker } from '../../src/core/tracker/readTracker';
import { readWav } from '../../src/core/wavFile';
import { keepSamples } from '../../src/ui/trackerImport/keepSamples';
import { modBytes, WAVE } from '../trackerBytes';

const ctx = { sampleRate: 48000, decodeAudioData: async (b: ArrayBuffer) => ({ duration: b.byteLength }) } as unknown as BaseAudioContext;
const module = (data: number) => readTracker(modBytes({ samples: [WAVE, { data: [data, 2, 3, 4] }, { ...WAVE, name: 'Twin' }] }), 'x.mod') as TrackerModule;
const loaded = () => listSamples().filter(s => !s.builtin);

beforeEach(async () => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  await setSamples(new Map(loaded().map(s => [s.id, null])));
});

it('keeps each sample once, in a category of the song’s name, and none when the file is opened again', async () => {
  const first = await keepSamples(ctx, module(1), [0, 1, 2, 1], 'Night drive');
  expect(loaded().map(s => [s.name, s.category])).toEqual([['Wave', 'Night drive'], ['Sample 2', 'Night drive']]);
  expect(first.ids.get(2)).toBe(first.ids.get(0));
  expect(readWav(storedSample(first.ids.get(0)!)!.bytes)).toMatchObject({ root: 60, loop: { from: 0, to: 64, kind: 'forward' } });
  expect((await keepSamples(ctx, module(1), [0, 1, 2], 'Night drive')).ids).toEqual(first.ids);
  expect(loaded()).toHaveLength(2);
});

it('gives another song of the same name a category of its own', async () => {
  await keepSamples(ctx, module(1), [1], 'Untitled');
  await keepSamples(ctx, module(9), [1], 'Untitled');
  expect(loaded().map(s => s.category)).toEqual(['Untitled', 'Untitled 2']);
});
