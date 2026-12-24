// A performance put into the song plays there, note for note, what was heard as it was launched.
import { describe, expect, it } from 'vitest';
import type { NoteReceiver } from '../../src/audio/noteReceiver';
import { Transport } from '../../src/audio/transport';
import { addScene, scenesFromSections, scenesOf, putSlot } from '../../src/core/launchGrid';
import { performed, performedBars } from '../../src/core/performed';
import { placedSections } from '../../src/core/sections';
import { lastBarEnd, makeClip, putClip, setTempo, songEnginePatch, songFromPatch, trackOf, type Song } from '../../src/core/song';
import { putLine } from '../../src/core/trackLines';
import { MIX } from '../../src/core/mixLines';
import { EXAMPLE_SONGS } from '../../src/songs';
import { voicePatch } from '../fixtures';

/** Plays a song on the module clock from a beat, pressing things at some beats, up to another. Returns the notes started, by track, each with its beat from `from`. */
function heard(s: Song, from: number, to: number, presses: readonly { at: number; do(t: Transport): void }[] = [], start?: (t: Transport) => void) {
  let now = 0;
  const notes: string[] = [];
  const receiver = (id: string): NoteReceiver => ({ noteOn: (n, _v, t) => void notes.push(`${s.tracks.findIndex(x => x.id === trackOf(id))} ${n} ${Math.round(((t - 0.05) * s.bpm / 60) * 1000)}`), noteOff: () => {}, allOff: () => {} });
  const transport = new Transport({ now: () => now, receiver });
  transport.setSong(s, songEnginePatch(s));
  transport.seek(from);
  if (start) start(transport); else transport.play(0, to);
  const left = [...presses], last = (to - from) * 60 / s.bpm + 0.05;
  for (; now < last; now += 0.025) {
    while (left.length && transport.position() >= left[0].at) left.shift()!.do(transport);
    transport.advance(now);
  }
  transport.stop();
  return { notes: [...new Set(notes)].filter(x => +x.split(' ')[2] < Math.round((to - from) * 1000) - 2).sort(), transport };
}

describe('a performance', () => {
  it.each(['Neon harbour', 'Waltz in the middle', 'One bar, many chords'])('of %s, put after the song and in its place, plays what was heard', name => {
    const base = EXAMPLE_SONGS.find(e => e.name === name)!.make(), { song: s } = scenesFromSections({ ...base, tempos: undefined, swing: undefined, loop: undefined });
    const [one, two, three] = scenesOf(s).slice(1).map(x => x.id), t = s.tracks.filter(x => x.slots?.[two])[0].id;
    const presses = [
      { at: 5.1, do: (x: Transport) => x.launcher.clip(t, two) }, { at: 17.3, do: (x: Transport) => x.launcher.scene(three) },
      { at: 30.2, do: (x: Transport) => x.launcher.clip(t, one) }, { at: 41.5, do: (x: Transport) => x.launcher.back(t) },
    ];
    const played = heard(s, 0, 48, presses, x => x.launcher.scene(one)), p = played.transport.launcher.performance()!, bars = performedBars(s, p);
    expect(bars).toEqual({ from: 0, to: 48 });
    expect(played.notes.length).toBeGreaterThan(40);
    const end = lastBarEnd(s)!, after = performed(s, p, 'after'), there = performed(s, p, 'inPlace');
    expect(heard(after, end, end + 48).notes).toEqual(played.notes);
    expect(heard(there, 0, 48).notes).toEqual(played.notes);
    // What was in the song stays
    expect(heard(after, 0, 40).notes).toEqual(heard(s, 0, 40).notes);
    expect(placedSections(after).slice(placedSections(s).length).map(x => [x.start - end, x.length])).toEqual([[0, 20], [20, 28]]);
    expect(placedSections(after)[0]).toEqual(placedSections(s)[0]);
  });

  it('leaves the lines of launched tracks where their knobs stood meanwhile', () => {
    let s = setTempo(songFromPatch(voicePatch()), 60);
    const t = s.tracks[0].id;
    s = putSlot(addScene(putClip(s, t, makeClip(0, 16)), 'One', undefined, 'one'), t, 'one', makeClip(0, 4, [{ pitch: 60, start: 0, length: 1, vel: 1 }]));
    s = putLine(s, t, { module: MIX, param: 'vol' }, [[0, 0], [16, 1.6]]);
    const p = { from: 4, to: 8, tracks: { [t]: [{ track: t, from: 4, now: { at: 4, start: 4, scene: 'one' } }, { track: t, from: 8 }] }, scenes: [] };
    const out = performed(s, p, 'inPlace'), line = out.tracks[0].auto!.vol!;
    expect(line.filter(x => x[0] === 4 || x[0] === 8).map(x => +x[1].toFixed(2))).toHaveLength(4);
    expect(line.find(x => x[0] === 4 && x[1] === 1)).toBeDefined();
    expect(out.tracks[0].clips.map(c => [c.start, c.length])).toEqual([[0, 4], [8, 8], [4, 4]]);
  });
});
