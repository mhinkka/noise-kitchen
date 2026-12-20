// Tests for the instruments a song's tooltip lists.
import { describe, expect, it } from 'vitest';
import { instrumentCategories } from '../../src/core/categories';
import { addTrack, renameTrack, songFromPatch } from '../../src/core/song';
import { songInstruments } from '../../src/core/songInstruments';
import { voicePatch } from '../fixtures';

describe('songInstruments', () => {
  const song = () => {
    const s = addTrack(songFromPatch({ ...voicePatch(), name: 'Lead', desc: 'A **bright** lead' }), { ...voicePatch(), name: 'Bass', desc: '  ' });
    return renameTrack(s, s.tracks[1].id, 'Low end');
  };

  it('lists one instrument per track, in order, with the track name and colour', () => {
    const s = song(), list = songInstruments(s);
    expect(list.map(u => [u.track, u.name])).toEqual([['Lead', 'Lead'], ['Low end', 'Bass']]);
    expect(list.map(u => u.color)).toEqual(s.tracks.map(t => t.color));
  });

  it('gives an instrument the colour of its category, apart from its track’s', () => {
    const s = songFromPatch({ ...voicePatch(), name: 'Sub', category: 'Bass' });
    expect(songInstruments(s)[0]).toMatchObject({ color: s.tracks[0].color, tint: instrumentCategories.color('Bass') });
    expect(songInstruments(song())[0].tint).toBe(instrumentCategories.color(''));
  });

  it('keeps a description only when it has text, and lists the modules', () => {
    const [lead, bass] = songInstruments(song());
    expect(lead.desc).toBe('A **bright** lead');
    expect(bass).not.toHaveProperty('desc');
    expect(bass).not.toHaveProperty('gm');
    expect(songInstruments(songFromPatch({ ...voicePatch(), gm: 39 }))[0].gm).toBe(39);
    expect(lead.modules.length).toBeGreaterThan(0);
  });
});
