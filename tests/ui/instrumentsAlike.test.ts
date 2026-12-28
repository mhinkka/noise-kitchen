// The instruments of the same kind as a track's, which its arrows go through.
import { expect, it } from 'vitest';
import { asChosen } from '../../src/core/instrumentInfo';
import { takesSends } from '../../src/core/sends';
import { songFromPatch } from '../../src/core/song';
import { PRESETS } from '../../src/presets';
import { alikeEntries, choicesFor, comparable, instrumentsIn } from '../../src/ui/tracks/instrumentsAlike';

it('are all of its category, by name, with its own marked', () => {
  const bass = PRESETS.find(p => p.name === 'Fat bass')!, [t] = songFromPatch(asChosen(bass.patch, bass.name, bass)).tracks;
  const names: string[] = [], list = instrumentsIn(alikeEntries(t, choicesFor(t, (_p, name) => { names.push(name); })));
  expect(list.map(e => e.label).sort()).toEqual(PRESETS.filter(p => p.category === 'Bass').map(p => p.name).sort());
  expect(list.filter(e => e.cur).map(e => e.label)).toEqual(['Fat bass']);
  list[0].onSelect();
  expect(names).toEqual([list[0].label]);
});

it('leave out those that do nothing with notes, on a track that has some', () => {
  const bass = PRESETS.find(p => p.name === 'Fat bass')!, [t] = songFromPatch(asChosen(bass.patch, bass.name, bass)).tracks, all = choicesFor(t, () => { /* nothing */ });
  const names = (x: typeof t) => comparable(x, all).map(c => c.name);
  expect(names(t)).toContain('Acid sequence');
  const played = names({ ...t, clips: [{ id: 'c', kind: 'notes', start: 0, length: 4, notes: [{ start: 0, length: 1, pitch: 40, vel: 1 }] }] });
  expect(played).toEqual(expect.arrayContaining(['Fat bass', 'Fuzz bass', 'GM drum kit', 'Acid sequence']));
  expect(names(t).length).toBeGreaterThan(played.length);
});

it('never lead a track to where the others are no longer offered, as an instrument that takes sends would', () => {
  const start = PRESETS.find(p => p.category === 'Effects & textures' && !takesSends(p.patch))!, [t] = songFromPatch(asChosen(start.patch, start.name, start)).tracks;
  const names = (x: typeof t) => comparable(x, choicesFor(x, () => { /* nothing */ })).map(c => c.name), all = names(t);
  expect(all).not.toContain('Shared hall');
  for (const p of PRESETS.filter(x => x.category === start.category && all.includes(x.name))) expect(names({ ...t, instrument: asChosen(p.patch, p.name, p) }), p.name).toEqual(all);
  const hall = PRESETS.find(p => p.name === 'Shared hall')!;
  expect(names({ ...t, instrument: asChosen(hall.patch, hall.name, hall) }).sort()).toEqual(['Shared echo', 'Shared hall', 'Shared room']);
});
