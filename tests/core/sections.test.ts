// The sections of a song: they lie end to end, on bar lines, and naming them changes no music.
import { describe, expect, it } from 'vitest';
import { overLimit } from '../../src/core/rearrange';
import { colorOfName, colorSection, copySection, deleteSection, deleteTime, dropPlace, freeName, insertTime, moveSection, moveSectionEnd, placedSections, removeSection, renameSection, SECTION_NAMES, sectionAt, sectionColor, startSection } from '../../src/core/sections';
import { MAX_SECTIONS, makeClip, putClip, sanitizeSong, songFromPatch, type Song } from '../../src/core/song';
import { compactSong, expandSong } from '../../src/core/songShare';
import { trackNotes } from '../../src/core/songPlayback';
import { timelineBeats } from '../../src/core/timeline';
import { EXAMPLE_SONGS } from '../../src/songs';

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

/** A song with a note at the start of each bar, whose pitch is the number of the bar in the song as it was, from 1. */
function numbered(sections: string, bars: number): Song {
  const s = song(bars, sections), [t] = s.tracks;
  return { ...s, tracks: [{ ...t, clips: [{ ...t.clips[0], notes: Array.from({ length: bars }, (_, i) => ({ pitch: i + 1, start: i * 4, length: 1, vel: 0.8 })) }] }] };
}
/** The bars of the old song that a song plays, in order. */
const bars = (s: Song) => trackNotes(s, s.tracks[0]).sort((a, b) => a.start - b.start).map(n => n.pitch).join(' ');

describe('moving, copying and deleting sections', () => {
  const s = numbered('A 2, B 1, C 3', 8);
  it('takes along what is in them, and leaves the rest of the song last', () => {
    const now = moveSection(s, 2, 1);
    expect([text(now), bars(now)]).toEqual(['A 2, C 3, B 1', '1 2 4 5 6 3 7 8']);
    const first = moveSection(s, 0, 3);
    expect([text(first), bars(first)]).toEqual(['B 1, C 3, A 2', '3 4 5 6 1 2 7 8']);
  });
  it('moving to where it is changes nothing', () => {
    for (const to of [1, 2, -1, 4]) expect(moveSection(s, 1, to)).toBe(s);
    expect(moveSection(s, 7, 0)).toBe(s);
  });
  it('copies get the next number, and clips of their own', () => {
    const now = copySection(s, 0, 2);
    expect([text(now), bars(now)]).toEqual(['A 2, B 1, A 2 2, C 3', '1 2 3 1 2 4 5 6 7 8']);
    const ids = now.tracks[0].clips.map(c => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('deletes one with its bars', () => {
    const now = deleteSection(s, 0);
    expect([text(now), bars(now)]).toEqual(['B 1, C 3', '3 4 5 6 7 8']);
    expect(deleteSection(s, 3)).toBe(s);
  });
  it('lands at the nearest edge', () => {
    expect([0, 3.9, 4, 9.9, 10, 17, 18, 99].map(beat => dropPlace(s, beat))).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });
  it('says when there would be too many', () => {
    const full: Song = { ...song(4), sections: Array.from({ length: MAX_SECTIONS }, (_, i) => ({ name: `S${i}`, length: 4 })) };
    expect(overLimit(full)).toBeUndefined();
    expect(overLimit(copySection(full, 0, 0))).toMatch(/too many sections/);
  });
  it.each(EXAMPLE_SONGS.map(x => [x.name, x.make()] as const))('%s plays a copied part as the part itself, and keeps through storage', (_, plain) => {
    const b = plain.beatsPerBar, from = 4 * b, to = 9 * b, end = 14 * b, by = end - from;
    const now = copySection({ ...plain, sections: [{ name: 'Intro', length: from }, { name: 'Verse', length: to - from }, { name: 'Chorus', length: end - to }] }, 1, 3);
    expect(overLimit(now)).toBeUndefined();
    expect(sanitizeSong(JSON.parse(JSON.stringify(now)))).toEqual(now);
    const starts = (x: Song, i: number, a: number, z: number, less = 0) => trackNotes(x, x.tracks[i]).filter(n => n.start > a + 1e-6 && n.start < z - 1e-6).map(n => `${n.pitch}@${(n.start - less).toFixed(3)}`).sort();
    plain.tracks.forEach((_t, i) => {
      expect(starts(now, i, end, end + to - from, by)).toEqual(starts(plain, i, from, to));
      expect(starts(now, i, 0, end)).toEqual(starts(plain, i, 0, end));
    });
  });
});

describe('colours', () => {
  it('are the same for the same kind, and differ for those on offer', () => {
    expect(colorOfName('Verse 2')).toBe(colorOfName('verse'));
    expect(colorOfName('Drop 1')).toBe(colorOfName('Drop 2'));
    expect(new Set(SECTION_NAMES.map(n => colorOfName(n))).size).toBe(SECTION_NAMES.length);
  });
  it('come out of the palette given, however short', () => {
    expect(['Intro', 'Verse', 'Pre-chorus'].map(n => colorOfName(n, ['#111111', '#222222']))).toEqual(['#111111', '#222222', '#111111']);
  });
  it('are kept once given, through every change of the sections, storage and links', () => {
    const s = colorSection(song(16, 'Intro 4, Verse 4, Chorus 8'), 1, '#123456'), colors = (x: Song) => x.sections!.map(y => `${y.name}${y.color ?? ''}`).join(' ');
    expect(sectionColor(s.sections![1])).toBe('#123456');
    expect(colors(s)).toBe('Intro Verse#123456 Chorus');
    expect(colors(moveSection(s, 1, 0))).toBe('Verse#123456 Intro Chorus');
    expect(colors(copySection(s, 1, 3))).toBe('Intro Verse#123456 Chorus Verse 2#123456');
    expect(colors(insertTime(deleteTime(s, 0, 4), 4, 4))).toBe(colors(s));
    expect(colors(moveSectionEnd(renameSection(s, 1, 'Solo'), 0, 8))).toBe('Intro Solo#123456 Chorus');
    expect(colors(startSection(s, 24, 'Break'))).toBe('Intro Verse#123456 Break Chorus');
    expect(sanitizeSong(JSON.parse(JSON.stringify(s)))!.sections).toEqual(s.sections);
    expect(expandSong(JSON.parse(JSON.stringify(compactSong(s))))!.sections).toEqual(s.sections);
    expect(colorSection(s, 1)).toEqual({ ...s, sections: s.sections!.map(({ name, length }) => ({ name, length })) });
    expect(sanitizeSong({ ...s, sections: [{ name: 'A', length: 4, color: 'red' }] })!.sections).toEqual([{ name: 'A', length: 4 }]);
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
