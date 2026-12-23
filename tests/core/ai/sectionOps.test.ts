// The assistant's operations on sections and bars.
import { describe, expect, it } from 'vitest';
import { editSong, type EditWorld } from '../../../src/core/ai/operations';
import { describeSong } from '../../../src/core/ai/songReader';
import { ToolInputError } from '../../../src/core/ai/toolInput';
import { makeClip, putClip, songFromPatch, type Song } from '../../../src/core/song';
import { trackNotes } from '../../../src/core/songPlayback';
import { voicePatch } from '../../fixtures';

const world: EditWorld = { instrument: () => undefined, moduleType: () => undefined, sample: () => undefined, trackPalette: ['#111111'], cablePalette: ['#abcdef'] };
/** Eight bars whose notes tell their bar: 61 in the first, 62 in the second. */
const base = songFromPatch(voicePatch());
const plain: Song = putClip(base, base.tracks[0].id, makeClip(0, 32, Array.from({ length: 8 }, (_, i) => ({ pitch: 61 + i, start: i * 4, length: 1, vel: 0.8 }))));
const run = (s: Song, ...ops: object[]) => editSong(s, ops, world);
const named = run(plain, { op: 'setSections', sections: [{ name: 'Verse', bar: 3 }, { name: 'Chorus', bar: 5 }, { name: 'Verse', bar: 7 }] }).song;
const names = (s: Song) => s.sections?.map(x => `${x.name} ${x.length / 4}`);
const bars = (s: Song) => trackNotes(s, s.tracks[0]).sort((a, b) => a.start - b.start).map(n => `${n.start / 4 + 1}:${n.pitch - 60}`).join(' ');
const fails = (fn: () => unknown, message: RegExp) => { expect(fn).toThrow(ToolInputError); expect(fn).toThrow(message); };

describe('the assistant’s section operations', () => {
  it('name the parts, which read_song lists, and take the names away', () => {
    expect(names(named)).toEqual(['Intro 2', 'Verse 2', 'Chorus 2', 'Verse 2 2']);
    expect(describeSong(named).sections).toEqual(['Intro: bars 1 to 2', 'Verse: bars 3 to 4', 'Chorus: bars 5 to 6', 'Verse 2: bars 7 to 8']);
    expect(bars(named)).toBe(bars(plain));
    expect(run(named, { op: 'setSections', sections: [] }).song).not.toHaveProperty('sections');
  });
  it('colour a section when asked, and keep the colours of names that stay', () => {
    const red = run(named, { op: 'setSections', sections: [{ name: 'Intro', bar: 1 }, { name: 'Verse', bar: 3, color: '#AA0000' }] }).song;
    const again = run(red, { op: 'setSections', sections: [{ name: 'Verse', bar: 1 }, { name: 'Chorus', bar: 5 }] }).song;
    expect(again.sections).toEqual([{ name: 'Verse', length: 16, color: '#aa0000' }, { name: 'Chorus', length: 16 }]);
    fails(() => run(named, { op: 'setSections', sections: [{ name: 'A', bar: 1, color: 'red' }] }), /#rrggbb/);
  });
  it('move a section with its music, before another or to the end', () => {
    const r = run(named, { op: 'moveSection', section: 'chorus', before: 'Verse' });
    expect(bars(r.song)).toBe('1:1 2:2 3:5 4:6 5:3 6:4 7:7 8:8');
    expect(r.changes[0].text).toBe('Moved “Chorus” before “Verse”');
    expect(names(run(named, { op: 'moveSection', section: 'Intro', before: 'end' }).song)).toEqual(['Verse 2', 'Chorus 2', 'Verse 2 2', 'Intro 2']);
  });
  it('copy a section, and delete one with its bars', () => {
    const r = run(named, { op: 'copySection', section: 'Chorus' }, { op: 'copySection', section: 'Chorus', before: 'end' }, { op: 'deleteSection', section: 'Verse' });
    expect(r.changes.map(c => c.text)).toEqual(['Copied “Chorus” right after it, as “Chorus 2”', 'Copied “Chorus” to the end, as “Chorus 3”', 'Deleted “Verse” and its bars']);
    expect(bars(r.song)).toBe('1:1 2:2 3:5 4:6 5:5 6:6 7:7 8:8 9:5 10:6');
  });
  it('put bars in and take them out', () => {
    const r = run(named, { op: 'insertBars', bar: 3, bars: 1 }, { op: 'deleteBars', bar: 1, bars: 2 });
    expect(bars(r.song)).toBe('2:3 3:4 4:5 5:6 6:7 7:8');
    expect(r.changes.map(c => c.text)).toEqual(['Inserted an empty bar before bar 3', 'Deleted 2 bars from bar 1 on']);
  });
  it('say what is wrong, and change nothing', () => {
    fails(() => run(plain, { op: 'copySection', section: 'Verse' }), /no sections.*setSections/);
    fails(() => run(named, { op: 'moveSection', section: 'Bridge', before: 'Verse' }), /no section “Bridge”.*Intro, Verse, Chorus, Verse 2/);
    fails(() => run(named, { op: 'moveSection', section: 'Verse', before: 'Chorus' }), /there already/);
    fails(() => run(named, { op: 'setSections', sections: [{ name: 'A', bar: 1.5 }] }), /“bar” must be a whole number/);
    fails(() => run(named, { op: 'setSections', sections: [{ name: 'A', bar: 1 }, { name: 'B', bar: 1 }] }), /same bar/);
    fails(() => run(named, { op: 'insertBars', bar: 12, bars: 1 }), /ends at bar 8/);
    fails(() => run(named, { op: 'deleteBars', bar: 8, bars: 2 }), /bars 1 to 8/);
    fails(() => run(named, { op: 'copySection', section: 'Verse', after: 'Chorus' }), /takes no “after”/);
  });
});
