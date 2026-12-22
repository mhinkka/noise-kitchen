// The menu of samples to put on a track: its groups, colours, tooltips and search.
import { beforeEach, expect, it, vi } from 'vitest';
import { addSample, listSamples, setSamples } from '../../src/audio/samples';
import { sampleCategories, sampleShelves } from '../../src/core/categories';
import { songFromPatch } from '../../src/core/song';
import type { MenuEntry, MenuItem, MenuSub } from '../../src/ui/menuLists';
import { sampleMenu } from '../../src/ui/samples/sampleMenu';

const ctx = { sampleRate: 48000, decodeAudioData: async () => ({ duration: 1.5 }) } as unknown as BaseAudioContext;
const empty = songFromPatch({ modules: [], cables: [], name: 'Lead' });
const labels = (list: MenuEntry[]) => list.map(e => e.label);
const actions = { onPick: vi.fn(), onFile: vi.fn(), onManage: vi.fn() };
const add = (name: string, category?: string) => addSample(ctx, name, new Uint8Array(20).buffer, { category }).then(r => r.id);

beforeEach(() => setSamples(new Map(listSamples().filter(s => !s.builtin).map(s => [s.id, null]))).then(() => {}));

it('has the song’s samples, the categories and those in none, each sample in its category’s colour with its details', async () => {
  const kick = await add('Kick.wav', 'Drums');
  await add('Take 1.wav');
  const song = { ...empty, tracks: empty.tracks.map(t => ({ ...t, clips: [{ id: 'c1', start: 0, length: 4, notes: [], kind: 'audio' as const, audio: { sample: kick, at: 0, secs: 1.5 } }] })) };
  const { entries } = sampleMenu(song, actions).read(), sub = (name: string) => entries.find(e => e.label === name) as MenuSub;
  expect(labels(entries)).toEqual(['In this song', 'Drums', 'No category', 'Built in', 'Load a sound file…', 'Manage samples…']);
  expect(labels(sub('In this song').items)).toEqual(['Kick']);
  expect(labels(sub('No category').items)).toEqual(['Take 1']);
  expect(labels(sub('Built in').items)).toHaveLength(4);
  const item = sub('Drums').items[0] as MenuItem;
  expect(item).toMatchObject({ color: sampleCategories.color('Drums'), tipTitle: 'Kick', subtitle: 'Drums', hint: '1.50 s' });
  expect(item.title).toContain('**Length:** 1\\.50 seconds');
  expect(item.title).toContain('**Used in this song:** Lead: 1 clip');
  expect((sub('Built in').items[0] as MenuItem).color).toBe(sampleShelves.color({ builtin: true }));
  item.onSelect();
  expect(actions.onPick).toHaveBeenCalledWith(kick);
});

it('marks the sample chosen, and offers none and files only where they can be chosen', () => {
  const onNone = vi.fn(), { onPick, onManage } = actions, read = (chosen?: string) => sampleMenu(empty, { onPick, onManage, onNone }, chosen).read().entries;
  expect(labels(read())).toEqual(['No sample', 'Built in', 'Manage samples…']);
  const marks = (chosen?: string) => { const [none, builtin] = read(chosen); return [(none as MenuItem).cur, (builtin as MenuSub).items.filter(e => (e as MenuItem).cur).map(e => e.key)]; };
  expect([marks(), marks('builtin:piano')]).toEqual([[true, []], [false, ['builtin:piano']]]);
  (read()[0] as MenuItem).onSelect();
  expect(onNone).toHaveBeenCalled();
});

it('finds samples by name, under their categories', async () => {
  await add('Drum take.wav');
  await add('Low drum.wav', 'Hits');
  const { search } = sampleMenu(empty, actions).read();
  expect(labels(search!.find('drum'))).toEqual(['Built in', 'Drum loop, 120 bpm', 'Hits', 'Low drum', 'No category', 'Drum take']);
  expect(search!.find('flute')).toEqual([]);
});
