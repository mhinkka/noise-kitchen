// What a click on the tooltip of an instrument or a song opens: a track of the song worked on, or a copy of anything else.
import { describe, expect, it } from 'vitest';
import { addTrack, songFromPatch } from '../../src/core/song';
import { PRESETS } from '../../src/presets';
import { EXAMPLE_SONGS } from '../../src/songs';
import { openedBy } from '../../src/ui/properties/stored';
import { instrumentChoices, instrumentTip } from '../../src/ui/presetMenu';
import { songsToChoose } from '../../src/ui/songMenu';

const now = addTrack(songFromPatch(PRESETS[0].patch), PRESETS[1].patch, []), shown = now.tracks[0].id;

describe('what a tooltip opens', () => {
  it('is the track itself in the song worked on, and the one on show where none is named', () => {
    expect(openedBy({ instrument: 'track' }, now, shown)).toEqual({ kind: 'track', id: shown });
    expect(openedBy({ instrument: 'in', of: { song: 'now' }, at: 1 }, now, shown)).toEqual({ kind: 'track', id: now.tracks[1].id });
    expect(openedBy({ song: 'now' }, now, shown)).toEqual({ kind: 'now' });
    expect(openedBy({ instrument: 'track', id: 'gone' }, now, shown)).toBeUndefined();
  });

  it('is found for every built-in instrument, with the details kept beside it', () => {
    for (const c of instrumentChoices(() => {})) {
      const x = openedBy(c.entry().opens!, now, shown);
      expect(x?.kind === 'instrument' && [x.patch.name, x.patch.desc]).toEqual([c.name, c.info?.desc]);
    }
  });

  it('is found for every example song, and for the instruments in it', () => {
    const named = songsToChoose(() => {}, '').categories().flatMap(c => c.items).flatMap(e => ('opens' in e && e.opens ? [e.opens] : []));
    expect(named).toHaveLength(EXAMPLE_SONGS.length);
    for (const r of named) expect(openedBy(r, now, shown)?.kind).toBe('song');
    const of = { song: 'example' as const, name: EXAMPLE_SONGS[0].name }, x = openedBy({ instrument: 'in', of, at: 0 }, now, shown);
    expect(x).toEqual({ kind: 'instrument', patch: EXAMPLE_SONGS[0].make().tracks[0].instrument });
  });

  it('is a new module for a type in the Add module panel', () => {
    const x = openedBy({ module: 'vco' }, now, shown);
    expect(x?.kind === 'modules' && [x.found.modules[0].type, x.found.patch]).toEqual(['vco', undefined]);
    expect(openedBy({ module: 'sub:Gone' }, now, shown)).toBeUndefined();
  });

  it('is nothing for what has been deleted', () => {
    expect(openedBy({ instrument: 'saved', name: 'Gone' }, now, shown)).toBeUndefined();
    expect(openedBy({ song: 'saved', name: 'Gone' }, now, shown)).toBeUndefined();
    expect(instrumentTip('X', PRESETS[0].patch, { instrument: 'track' }).opens).toEqual({ instrument: 'track' });
  });
});
