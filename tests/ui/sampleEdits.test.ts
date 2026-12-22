// Managing samples: every change and its undo, files that bring samples, and finding all places that use one. There is no IndexedDB here, so the
// samples live in memory only, as in a browser that stores nothing.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addZone, EMPTY_MULTI } from '../../src/core/multi';
import { addSample, exportSamples, getBuffer, importSamples, listSamples, onSampleSounds, setSamples, storedSample } from '../../src/audio/samples';
import { writeClip } from '../../src/core/clipboard';
import { emptySub } from '../sampleFixtures';
import { placeCounts, samplePlaces } from '../../src/core/sampleUse';
import { songFromPatch, type Song } from '../../src/core/song';
import type { ModuleState, Patch } from '../../src/core/types';
import type { Deed } from '../../src/ui/useHistory';
import { instrumentStore } from '../../src/ui/library';
import { savePreset } from '../../src/ui/modulePresetStore';
import { sampleCategories } from '../../src/ui/samples/sampleCategories';
import { SampleEdits } from '../../src/ui/samples/sampleEdits';
import { sampleHolders } from '../../src/ui/samples/sampleHolders';
import { savedSongs } from '../../src/ui/songLibrary';
import { install } from '../../src/ui/subLibraries';
import { saveSub } from '../../src/ui/subLibrary';
import { trackClipboard } from '../../src/ui/tracks/trackClipboard';

let texts: Map<string, string>, deeds: Deed[], failed: ReturnType<typeof vi.fn>, edits: SampleEdits;
const ctx = { sampleRate: 48000, decodeAudioData: async (b: ArrayBuffer) => ({ duration: b.byteLength }) } as unknown as BaseAudioContext;
const add = (name: string, category?: string) => addSample(ctx, name, new Uint8Array([1, 2, 3]).buffer, { category }).then(r => r.id);
const loaded = () => listSamples().filter(s => !s.builtin);

beforeEach(async () => {
  texts = new Map();
  vi.stubGlobal('localStorage', { getItem: (k: string) => texts.get(k) ?? null, setItem: (k: string, v: string) => { texts.set(k, v); }, removeItem: (k: string) => { texts.delete(k); } });
  await setSamples(new Map(loaded().map(s => [s.id, null])));
  deeds = [];
  failed = vi.fn();
  edits = new SampleEdits(d => deeds.push(d), failed);
});

describe('changing samples', () => {
  it('renames and moves them, keeping the id, and undoes it', async () => {
    const id = await add('kick.wav');
    expect(edits.rename(id, '  Big kick ')).toBe('Renamed the sample “kick” to “Big kick”');
    edits.move([id], 'Drums');
    expect(storedSample(id)).toMatchObject({ name: 'Big kick', category: 'Drums', secs: 3 });
    expect([edits.rename(id, 'Big kick'), edits.rename(id, ' '), edits.move([id], 'Drums'), edits.move(['builtin:piano'], 'Drums')]).toEqual([null, null, null, null]);
    deeds[1].undo();
    expect(storedSample(id)).not.toHaveProperty('category');
    deeds[0].undo();
    expect(storedSample(id)?.name).toBe('kick');
  });

  it('deletes them so that undo brings back the same one, and tells what plays them', async () => {
    const id = await add('kick.wav', 'Drums'), was = storedSample(id), heard: string[] = [];
    const stop = onSampleSounds(ids => heard.push([...ids].join()));
    expect(edits.delete([id, 'builtin:piano'])).toBe('Deleted the sample “kick”');
    expect([storedSample(id), await getBuffer(ctx, id), loaded().length]).toEqual([undefined, null, 0]);
    deeds[0].undo();
    expect(storedSample(id)).toBe(was);
    expect(await getBuffer(ctx, id)).not.toBeNull();
    deeds[0].redo();
    expect(storedSample(id)).toBeUndefined();
    stop();
    expect(heard).toEqual([id, id, id]);
  });

  it('says when the browser would not store it', async () => {
    const id = await add('kick.wav');
    edits.rename(id, 'x');
    await vi.waitFor(() => expect(failed).toHaveBeenCalled());
  });
});

describe('changing categories', () => {
  it('renames one with its samples, but not onto another', async () => {
    const id = await add('a.wav', 'Drums');
    sampleCategories.create('Voices');
    expect(edits.renameCategory('Drums', 'voices')).toHaveProperty('error');
    edits.renameCategory('Drums', 'Beats');
    expect([sampleCategories.own(), storedSample(id)?.category]).toEqual([['Beats', 'Voices'], 'Beats']);
    deeds[0].undo();
    expect([sampleCategories.own(), storedSample(id)?.category]).toEqual([['Drums', 'Voices'], 'Drums']);
  });

  it('deletes one and keeps its samples, or deletes them too', async () => {
    const a = await add('a.wav', 'Drums'), b = await add('b.wav', 'Drums');
    edits.deleteCategory('Drums', false);
    expect([sampleCategories.own(), storedSample(a)?.category, loaded().length]).toEqual([[], undefined, 2]);
    deeds[0].undo();
    expect(edits.deleteCategory('Drums', true)).toBe('Deleted the category “Drums” and 2 samples');
    expect([sampleCategories.own(), loaded().length]).toEqual([[], 0]);
    deeds[1].undo();
    expect([sampleCategories.own(), storedSample(b)?.category]).toEqual([['Drums'], 'Drums']);
  });
});

describe('samples in files', () => {
  it('carry their categories, and leave those that are here as they are', async () => {
    const id = await add('a.wav', 'Drums'), file = await exportSamples([id]);
    edits.rename(id, 'Mine');
    edits.move([id], 'Own');
    expect(await importSamples(ctx, file)).toBe(0);
    expect(storedSample(id)).toMatchObject({ name: 'Mine', category: 'Own' });
    edits.delete([id]);
    expect(await importSamples(ctx, { ...file, 'smp-old12345': { name: 'Old', data: file[id].data }, 'builtin:piano': file[id] })).toBe(2);
    expect([storedSample(id)?.category, storedSample('smp-old12345')?.name, sampleCategories.own()]).toEqual(['Drums', 'Old', ['Drums']]);
  });
});

describe('the places that use a sample', () => {
  const ID = 'smp-here', sampler: ModuleState = { id: 's1', type: 'sampler', params: {}, sample: ID };
  const patch: Patch = { modules: [sampler], cables: [] }, empty: Song = songFromPatch({ modules: [], cables: [], name: 'Lead' });
  const withClip: Song = { ...empty, tracks: empty.tracks.map(t => ({ ...t, clips: [{ id: 'c1', start: 0, length: 4, notes: [], kind: 'audio', audio: { sample: ID, at: 0, secs: 2 } }] })) };
  const multi: ModuleState = { id: 'm1', type: 'multi', params: {}, multi: addZone(EMPTY_MULTI, { sample: ID }).multi };
  const inSub = emptySub(patch);
  const found = (song = empty) => samplePlaces(sampleHolders(song), ID).map(p => p.text);

  it.each<[string, () => void, string]>([
    ['a saved song, in a clip', () => savedSongs.save('Tune', withClip), 'Saved song “Tune”: Lead: 1 clip'],
    ['a saved song, inside a sub-patch', () => savedSongs.save('Tune', songFromPatch({ modules: [inSub], cables: [], name: 'Lead' })), 'Saved song “Tune”: Lead: its instrument'],
    ['a saved instrument', () => instrumentStore.save('Pad', patch), 'Saved instrument “Pad”'],
    ['a saved sub-patch', () => saveSub(inSub), 'Sub-patch “Inner” in My sub-patches'],
    ['an installed library', () => install({ name: 'Lib', description: '', subs: [{ name: 'Inner', module: inSub }] }), 'Library “Lib”'],
    ['a module preset', () => savePreset(sampler, 'Hit'), 'Module preset “Hit”'],
    ['a preset of a MULTI', () => savePreset(multi, 'Kit'), 'Module preset “Kit”'],
    ['copied modules', () => writeClip({ modules: [sampler], cables: [], inputs: [] }), 'Modules copied last'],
    ['copied clips', () => trackClipboard.write({ kind: 'clips', rows: [withClip.tracks[0].clips] }), 'Track or clips copied last'],
    ['a copied track', () => trackClipboard.write({ kind: 'track', track: withClip.tracks[0] }), 'Track or clips copied last'],
  ])('include %s', (_what, make, text) => {
    trackClipboard.write({ kind: 'clips', rows: [] });
    expect(found()).toEqual([]);
    make();
    expect(found()).toEqual([text]);
  });

  it('include the open song, with the track to go to, and are counted', () => {
    trackClipboard.write({ kind: 'clips', rows: [] });
    const holders = sampleHolders(withClip);
    expect(samplePlaces(holders, ID)).toEqual([{ text: 'This song: Lead: 1 clip', track: withClip.tracks[0].id }]);
    expect(placeCounts(holders)).toEqual(new Map([[ID, 1]]));
  });
});
