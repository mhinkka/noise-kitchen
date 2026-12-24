// Bars whose length changes along the song: where they are, what is done to the changes, and what counts by them.
import { describe, expect, it } from 'vitest';
import { barAt, barLineFrom, barOf, barOfBeat, barsAfter, barsBetween, beatOfBar, nearestBar, type Bars } from '../../src/core/bars';
import { chordSpans, putChords } from '../../src/core/chordTrack';
import { editSong } from '../../src/core/ai/operations';
import { midiSong } from '../../src/core/midiImport';
import { midiOfSong } from '../../src/core/midiExport';
import { meterName } from '../../src/core/meter';
import { moveMeter, putMeter, putMeterFor, removeMeter } from '../../src/core/meterEdits';
import { emptyBars, rearranged } from '../../src/core/rearrange';
import { quantizeNotes } from '../../src/core/notes';
import { copySection, deleteTime, insertTime, placedSections, startSection } from '../../src/core/sections';
import { barCount, lastBarEnd, makeClip, sanitizeSong, songFromPatch, type Song } from '../../src/core/song';
import { barBeat, barBeatsIn } from '../../src/core/songTime';
import { gridOf, SNAPS, snapDown, snapTo, stepEnd } from '../../src/core/timeline';

/** Two bars of 4, one of 2, then bars of 3 but the first is cut short after 2 beats, then bars of 4. */
const bars: Bars = { beatsPerBar: 4, meters: [{ beat: 8, beatsPerBar: 2 }, { beat: 10, beatsPerBar: 3 }, { beat: 12, beatsPerBar: 4 }] };
const LINES = [0, 4, 8, 10, 12, 16, 20];
const song = (more: Partial<Song> = {}, length = 20): Song => {
  const s = songFromPatch({ modules: [], cables: [] });
  return { ...s, ...more, tracks: [{ ...s.tracks[0], clips: [makeClip(0, length, [{ pitch: 60, start: 0, length: 1, vel: 1 }])] }] };
};

describe('bars', () => {
  it('starts one at every change, wherever it is', () => {
    expect(LINES.map((_, i) => barOf(bars, i).start)).toEqual(LINES);
    expect(barsBetween(bars, 0, 20).map(b => [b.index, b.start, b.end])).toEqual(LINES.slice(0, -1).map((b, i) => [i, b, LINES[i + 1]]));
    expect([barAt(bars, 11.5), barAt(bars, 12 - 1e-8).index]).toEqual([{ index: 3, start: 10, end: 12, length: 3 }, 4]);
    expect(barsBetween(bars, 9, 10)).toHaveLength(1);
  });

  it('finds lines and numbers both ways', () => {
    expect([nearestBar(bars, 9.2), nearestBar(bars, 8.9), nearestBar(bars, 14)]).toEqual([10, 8, 16]);
    expect([barLineFrom(bars, 10), barLineFrom(bars, 10.1)]).toEqual([10, 12]);
    for (const beat of [0, 3, 8, 9, 10.5, 12, 19]) expect(beatOfBar(bars, barOfBeat(bars, beat))).toBeCloseTo(beat);
    expect([beatOfBar(bars, 3.5), beatOfBar({ beatsPerBar: 3 }, 2.5), barsAfter(bars, 4, 2)]).toEqual([9, 4.5, 10]);
  });

  it('says the place and gives the beats of the metronome by them', () => {
    expect([barBeat(9, bars), barBeat(10, bars), barBeat(13, bars)]).toEqual(['3.2', '4.1', '5.2']);
    const clicks = barBeatsIn({ from: 7, to: 13, time: 0, spb: 0.5, jump: false }, bars);
    expect(clicks.map(c => c.first)).toEqual([false, true, false, true, false, true]);
  });

  it('lets every grid start afresh at each change', () => {
    const odd: Bars = { beatsPerBar: 3.5, meters: [{ beat: 7, beatsPerBar: 4 }] };
    expect([snapTo(9.4, gridOf('bar', odd)), snapTo(8.2, gridOf('beat', odd)), snapDown(7.4, gridOf('third', odd))]).toEqual([11, 8, 7 + 1 / 3]);
    for (const { id } of SNAPS.filter(s => s.id !== 'off')) {
      const g = gridOf(id, bars), lines: number[] = [];
      for (let at = 0; at < 20 - 1e-6; at = stepEnd(at, g)) lines.push(at);
      for (const b of LINES.slice(0, -1)) expect(lines.some(x => Math.abs(x - b) < 1e-6), `${id} at ${b}`).toBe(true);
      for (const x of lines) expect(snapTo(x, g)).toBeCloseTo(x);
    }
    const [n] = quantizeNotes([{ pitch: 60, start: 1.2, length: 1, vel: 1 }], gridOf('bar', bars), 8);
    expect(n.start).toBe(2);
  });
});

describe('changes of the bar length', () => {
  it('are put at the bar a beat is in, and dropped where they change nothing', () => {
    const s = putMeter(song(), 5, 3);
    expect(s.meters).toEqual([{ beat: 4, beatsPerBar: 3 }]);
    expect(putMeter(s, 4, 4).meters).toBeUndefined();
    expect(putMeter(s, 1, 3)).toMatchObject({ beatsPerBar: 3, meters: [{ beat: 4, beatsPerBar: 3 }] }); // the bar before stays cut short
    expect(putMeterFor(song(), 8, 2, 1).meters).toEqual([{ beat: 8, beatsPerBar: 2 }, { beat: 10, beatsPerBar: 4 }]);
    expect(removeMeter(s, 4).meters).toBeUndefined();
  });

  it('move to the bar lines there are without them', () => {
    const s = putMeter(song(), 4, 3);
    expect(moveMeter(s, 4, 11).meters).toEqual([{ beat: 12, beatsPerBar: 3 }]);
    expect(moveMeter(s, 4, 1)).toBe(s);
  });

  it('are kept by a saved song, tidied', () => {
    const saved = { ...song(), meters: [{ beat: 12, beatsPerBar: 99 }, { beat: 8, beatsPerBar: 2.6 }, { beat: -1, beatsPerBar: 2 }, { beat: 4, beatsPerBar: 4 }, 'x'] };
    expect(sanitizeSong(JSON.parse(JSON.stringify(saved)))!.meters).toEqual([{ beat: 8, beatsPerBar: 2.5 }, { beat: 12, beatsPerBar: 16 }]);
  });

  it('count in the length of the song, its sections and chords', () => {
    const s = song(bars);
    expect([barCount(s), lastBarEnd(s), barCount(song(bars, 11)), lastBarEnd(song(bars, 11))]).toEqual([6, 20, 4, 12]);
    const chords = putChords(s, 4, [0, 5, 7, 0].map(root => ({ root, kind: 'maj' as const })));
    expect(chordSpans(chords).map(c => c.beat)).toEqual([4, 8, 10, 12]);
    expect(placedSections(startSection(s, 9, 'Bridge')).map(x => [x.start, x.end])).toEqual([[0, 8], [8, 20]]);
  });

  it('go along when bars are moved, copied, put in and taken out', () => {
    const s = startSection(startSection(song(bars), 8, 'Turn'), 12, 'End');
    expect(copySection(s, 1, 0)).toMatchObject({ beatsPerBar: 2, meters: [{ beat: 2, beatsPerBar: 3 }, { beat: 4, beatsPerBar: 4 }, { beat: 12, beatsPerBar: 2 }, { beat: 14, beatsPerBar: 3 }, { beat: 16, beatsPerBar: 4 }] });
    expect(emptyBars(s, 10, 2)).toBe(4);
    expect(insertTime(s, 10, 4).meters).toEqual([{ beat: 8, beatsPerBar: 2 }, { beat: 14, beatsPerBar: 3 }, { beat: 16, beatsPerBar: 4 }]);
    expect(deleteTime(s, 8, 12).meters).toBeUndefined();
    expect(rearranged(s, [{ from: 0, to: 9 }, { from: 9, to: 20 }]).meters).toEqual(bars.meters);
  });

  it('go out in a MIDI file and come back', () => {
    const s = song(bars), { file } = midiOfSong(s, [{ track: s.tracks[0], gm: 1 }] as Parameters<typeof midiOfSong>[1]), back = midiSong(file);
    expect(back).toMatchObject({ beatsPerBar: 4, meters: bars.meters, remarks: [] });
  });

  it('are made by the assistant, whose bars follow them', () => {
    const world = { instrument: () => undefined, moduleType: () => undefined, sample: () => undefined, trackPalette: ['#111111'], cablePalette: ['#111111'] } as unknown as Parameters<typeof editSong>[2];
    const s = song(), r = editSong(s, [{ op: 'barLength', bar: 3, beats: 2, bars: 1 }, { op: 'moveClip', clip: s.tracks[0].clips[0].id, bar: 4, bars: 2 }], world);
    expect(r.song.meters).toEqual([{ beat: 8, beatsPerBar: 2 }, { beat: 10, beatsPerBar: 4 }]);
    expect(r.song.tracks[0].clips[0]).toMatchObject({ start: 10, length: 8 });
    expect(r.changes[0].text).toBe(`Set bar 3 to ${meterName(2)}`);
    expect(() => editSong(s, [{ op: 'barLength', beats: 3.3 }], world)).toThrow(/quarter notes/);
  });
});
