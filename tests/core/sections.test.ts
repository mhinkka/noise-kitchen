// The sections of a song: they lie end to end, on bar lines, and naming them changes no music.
import { describe, expect, it } from 'vitest';
import { deleteTime, freeName, insertTime, moveSectionEnd, placedSections, removeSection, SECTION_NAMES, sectionAt, sectionColor, startSection } from '../../src/core/sections';
import { MAX_SECTIONS, makeClip, putClip, sanitizeSong, songFromPatch, type Song } from '../../src/core/song';
import { compactSong, expandSong } from '../../src/core/songShare';
import { timelineBeats } from '../../src/core/timeline';

/** A song of so many bars, with sections given as "Intro 4, Verse 8", in bars. */
function song(bars: number, sections = ''): Song {
  const s = songFromPatch({ modules: [], cables: [] }), list = sections ? sections.split(', ').map(x => { const [, name, n] = /^(.*) (\d+)$/.exec(x)!; return { name, length: Number(n) * 4 }; }) : [];
  return { ...(bars ? putClip(s, s.tracks[0].id, makeClip(0, bars * 4)) : s), ...(list.length ? { sections: list } : {}) };
}
const text = (s: Song) => (s.sections ?? []).map(x => `${x.name} ${x.length / 4}`).join(', ');

describe('starting a section', () => {
  it('goes to the end of the song, and names what is before it', () => {
    expect(text(startSection(song(16), 0, 'Verse'))).toBe('Verse 16');
    expect(text(startSection(song(16), 17, 'Verse'))).toBe('Intro 4, Verse 12');
    expect(text(startSection(song(16), 16, 'Intro'))).toBe('Intro 2 4, Intro 12');
  });
  it('cuts the one there in two, and renames one that starts there', () => {
    expect(text(startSection(song(16, 'Intro 4, Verse 12'), 33, 'Chorus'))).toBe('Intro 4, Verse 4, Chorus 8');
    expect(text(startSection(song(16, 'Intro 4, Verse 12'), 18, 'Chorus'))).toBe('Intro 4, Chorus 12');
  });
  it('after the last one makes that go on to it, and is a bar long at least', () => {
    expect(text(startSection(song(24, 'Intro 4, Verse 8'), 64, 'Chorus'))).toBe('Intro 4, Verse 12, Chorus 8');
    expect(text(startSection(song(12, 'Intro 4, Verse 8'), 48, 'Chorus'))).toBe('Intro 4, Verse 8, Chorus 1');
    expect(text(startSection(song(0), 8, 'Verse'))).toBe('Intro 2, Verse 1');
  });
  it('numbers names that repeat', () => {
    const s = song(12, 'Verse 4, Chorus 4, Verse 2 4');
    expect(freeName(s, 'Verse')).toBe('Verse 3');
    expect(freeName(s, 'chorus')).toBe('chorus 2');
    expect(freeName(s, 'Verse', 0)).toBe('Verse');
    expect(freeName(s, 'Bridge')).toBe('Bridge');
    expect(freeName(song(4, '7 4'), '7')).toBe('7 2');
  });
});

describe('changing sections', () => {
  const s = song(16, 'Intro 4, Verse 8, Chorus 4');
  it('finds them', () => {
    expect(placedSections(s).map(x => [x.start, x.end])).toEqual([[0, 16], [16, 48], [48, 64]]);
    expect(sectionAt(s, 16)?.name).toBe('Verse');
    expect(sectionAt(s, 64)).toBeUndefined();
  });
  it('takes a name away without moving the others', () => {
    expect(text(removeSection(s, 1))).toBe('Intro 12, Chorus 4');
    expect(text(removeSection(s, 0))).toBe('Verse 12, Chorus 4');
    expect(text(removeSection(s, 2))).toBe('Intro 4, Verse 12');
    expect(removeSection(song(4, 'Verse 4'), 0)).not.toHaveProperty('sections');
  });
  it('moves an edge by whole bars, leaving a bar on either side', () => {
    expect(text(moveSectionEnd(s, 0, 22.5))).toBe('Intro 6, Verse 6, Chorus 4');
    expect(text(moveSectionEnd(s, 0, 0))).toBe('Intro 1, Verse 11, Chorus 4');
    expect(text(moveSectionEnd(s, 0, 99))).toBe('Intro 11, Verse 1, Chorus 4');
    expect(text(moveSectionEnd(s, 2, 80))).toBe('Intro 4, Verse 8, Chorus 8');
    expect(moveSectionEnd(s, 0, 16.4)).toBe(s);
    expect(moveSectionEnd(s, 0, 22).tracks).toBe(s.tracks);
  });
  it('go along with bars put in and taken out', () => {
    expect(text(insertTime(s, 24, 8))).toBe('Intro 4, Verse 10, Chorus 4');
    expect(text(insertTime(s, 16, 8))).toBe('Intro 6, Verse 8, Chorus 4');
    expect(text(insertTime(s, 0, 8))).toBe('Intro 6, Verse 8, Chorus 4');
    expect(text(insertTime(s, 64, 8))).toBe('Intro 4, Verse 8, Chorus 4');
    expect(text(deleteTime(s, 8, 56))).toBe('Intro 2, Chorus 2');
    expect(text(deleteTime(s, 16, 48))).toBe('Intro 4, Chorus 4');
    expect(deleteTime(s, 0, 64)).not.toHaveProperty('sections');
  });
});

describe('colours', () => {
  it('are the same for the same kind, and differ for those on offer', () => {
    expect(sectionColor('Verse 2')).toBe(sectionColor('verse'));
    expect(sectionColor('Drop 1')).toBe(sectionColor('Drop 2'));
    expect(new Set(SECTION_NAMES.map(sectionColor)).size).toBe(SECTION_NAMES.length);
  });
});

describe('keeping sections', () => {
  it('through storage and links', () => {
    const s = song(16, 'Intro 4, Verse 12');
    expect(sanitizeSong(JSON.parse(JSON.stringify(s)))!.sections).toEqual(s.sections);
    expect(expandSong(JSON.parse(JSON.stringify(compactSong(s))))!.sections).toEqual(s.sections);
  });
  it('without what is broken', () => {
    const read = (sections: unknown) => sanitizeSong({ ...song(4), sections })!.sections;
    expect(read([{ name: '  ', length: 4 }, { name: 'A', length: 0 }, { name: 'B' }, null, { name: 'C'.repeat(99), length: 8 }])).toEqual([{ name: 'Section', length: 4 }, { name: 'C'.repeat(40), length: 8 }]);
    expect(read('x')).toBeUndefined();
    expect(read(Array.from({ length: 300 }, () => ({ name: 'A', length: 4 })))).toHaveLength(MAX_SECTIONS);
    expect(read([{ name: 'A', length: 1e9 }])).toBeUndefined();
  });
  it('shows them on the timeline past the last clip', () => {
    expect(timelineBeats(song(4, 'Intro 4, Verse 60'))).toBeGreaterThan(64 * 4);
  });
});
