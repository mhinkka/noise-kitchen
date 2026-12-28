// Every example song must load cleanly, be heard, and fit the instruments that play it.
import { describe, expect, it, vi } from 'vitest';
import { enginePatch } from '../src/core/bypass';
import { isSung, sanitizeLyrics } from '../src/core/lyrics';
import { barAt, beatOfBar } from '../src/core/bars';
import { showLyrics } from '../src/core/lyricSets';
import { chordAt, CHORDS } from '../src/core/chords';
import { inKey, keyAt } from '../src/core/scales';
import { songNotesAt } from '../src/core/songNotes';
import { placedSections } from '../src/core/sections';
import { lastBarEnd, sanitizeSong, songEnd, type Song } from '../src/core/song';
import { isEffectTrack } from '../src/core/sends';
import { noteRoute, noteTargets, playsDrums, trackNotes } from '../src/core/songPlayback';
import { presetNamed } from '../src/presets';
import { EXAMPLE_SONGS, exampleNamed, exampleOf } from '../src/songs';
import { melody, scoreClips, topLine } from '../src/songs/songKit';

const SONGS = EXAMPLE_SONGS.map(s => [s.name, s] as const);
const song = (name: string): Song => EXAMPLE_SONGS.find(s => s.name === name)!.make();
/** Every note of a track as it plays. */
const played = (s: Song, track: number) => trackNotes(s, s.tracks[track], 0, songEnd(s));

describe('example songs', () => {
  it('have names of their own, which are recognised', () => {
    expect(new Set(EXAMPLE_SONGS.map(s => s.name)).size).toBe(EXAMPLE_SONGS.length);
    expect(exampleNamed(' canon IN d ')?.name).toBe('Canon in D');
    expect(exampleNamed('Canon in D 2')).toBeUndefined();
    expect(EXAMPLE_SONGS.every(s => exampleOf(s.make()) === s)).toBe(true);
  });

  it.each(SONGS)('%s loads unchanged, with valid cables', (name, s) => {
    // Its instruments say which built-in ones they are, and need no guess when it is read back
    expect(s.make().tracks.filter(t => t.instrument.builtin === undefined && presetNamed(t.instrument.name ?? '')).map(t => t.instrument.name)).toEqual([]);
    const warn = vi.spyOn(console, 'warn');
    const made = s.make();
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
    expect(made.name).toBe(name);
    expect(sanitizeSong(JSON.parse(JSON.stringify(made)))).toEqual(made);
  });

  it.each(SONGS)('%s has every note inside its clip, and an instrument to play it', (_, s) => {
    for (const t of s.make().tracks.filter(t => !isEffectTrack(t))) {
      expect(noteRoute(t.instrument).names, t.name).toHaveLength(1);
      const outside = t.clips.flatMap(c => c.notes.filter(n => n.start < 0 || n.start + n.length > (c.loop ?? c.length) + 1e-9));
      expect(outside, t.name).toEqual([]);
    }
  });

  it.each(SONGS)('%s never asks for more voices than an instrument has', (_, s) => {
    const made = s.make();
    made.tracks.forEach((t, i) => {
      if (isEffectTrack(t)) return; // it plays no notes
      const p = enginePatch(t.instrument), id = noteTargets(p)[0], m = p.modules.find(x => x.id === id)!;
      if (m.type === 'kit') return; // drums ring as they like
      const voices = m.params.poly || p.cables.some(c => c.from.m === id && c.from.p === 'pv') ? 4 : 1;
      const notes = played(made, i);
      const over = notes.filter(n => notes.filter(x => x.start <= n.start && x.end > n.start + 1e-6).length > voices);
      expect(over.map(n => n.start), `beats where ${t.name} has more than ${voices}`).toEqual([]);
    });
  });
});

describe('the sections of the songs', () => {
  it.each(SONGS)('%s has them from its first bar to its last, each on a bar line', (_, s) => {
    const made = s.make(), all = placedSections(made);
    expect(all.length).toBeGreaterThan(3);
    expect(all[all.length - 1].end).toBe(lastBarEnd(made));
    for (const x of all) expect([x.length > 0, x.start - barAt(made, x.start).start]).toEqual([true, 0]);
  });

  /** The share of the notes in the first bars of a section that come again in another. */
  const alike = (name: string, a: string, b: string, bars = 15) => {
    const s = song(name), all = placedSections(s), notes = s.tracks.map((_, i) => played(s, i));
    const of = (n: string) => { const { start } = all.find(x => x.name === n)!; return new Set(notes.flatMap((ns, i) => ns.filter(x => x.start >= start && x.start < start + bars * s.beatsPerBar).map(x => `${i} ${x.pitch} ${(x.start - start).toFixed(2)}`))); };
    const one = of(a), two = of(b);
    return [...one].filter(x => two.has(x)).length / one.size;
  };
  it.each([['The Entertainer', 'A', 'A 2'], ['Eine kleine Nachtmusik', 'Exposition', 'Recapitulation'], ['Symphony No. 7: Allegretto', 'Middle', 'Middle 2', 12], ['Neon harbour', 'Hook', 'Hook 2', 8],
    ['One bar, many chords', 'Chorus', 'Chorus 2', 7]] as [string, string, string, number?][])('%s: %s comes again as %s', (name, a, b, bars) => {
    expect(alike(name, a, b, bars)).toBeGreaterThan(0.8);
  });
});

describe('Canon in D', () => {
  it('has three violins that play the same, two bars apart, up to the closing chord', () => {
    const s = song('Canon in D');
    const [a, b, c] = [0, 1, 2].map(i => played(s, i).filter(n => n.start < 224).map(n => [n.pitch, n.start - 8 * (i + 1), n.end - 8 * (i + 1)]));
    expect(a.length).toBe(592);
    expect(b).toEqual(a.slice(0, b.length));
    expect(c).toEqual(a.slice(0, c.length));
    expect([b.length, c.length]).toEqual([576, 560]);
  });
});

describe('Greensleeves', () => {
  it('fills its verses exactly, tune, second part, variation, lute and bass alike', () => {
    const s = song('Greensleeves'), verses = s.tracks.flatMap(t => t.clips.filter(c => c.length === 48 && !c.loop));
    expect(verses).toHaveLength(12);
    // Only the last verse ends early, as nothing follows its last note
    for (const c of verses) expect(Math.max(...c.notes.map(n => n.start + n.length)), `bar ${c.start / 3}`).toBeCloseTo(c.start === 156 && c.notes[0].pitch > 60 ? 47.5 : 48);
    expect(songEnd(s)).toBe(70 * 3);
  });
  it('has the notes of the tune on the beats of the variation', () => {
    const s = song('Greensleeves'), tune = played(s, 0).filter(n => n.start < 60), varied = played(s, 2);
    const same = tune.filter(n => n.start >= 12 && n.start % 1.5 === 0).map(n => varied.some(v => v.start === n.start + 96 && v.pitch === n.pitch));
    expect(same.filter(Boolean).length / same.length).toBeGreaterThan(0.8);
  });
});

describe('Prelude in C', () => {
  it('has the notes of the score: sixteen to a bar, and a chord at the end', () => {
    const s = song('Prelude in C'), notes = played(s, 0);
    expect(notes).toHaveLength(34 * 16 + 4);
    expect(notes.slice(0, 8).map(n => n.pitch)).toEqual([60, 64, 67, 72, 76, 67, 72, 76]);
  });
});

describe('The songs from scores', () => {
  const shape = (name: string) => { const s = song(name); return [s.tracks.length, songEnd(s) / s.beatsPerBar, s.tracks.reduce((n, _, i) => n + played(s, i).length, 0)]; };

  it('have all their tracks, bars and notes', () => {
    expect(shape('The Entertainer')).toEqual([2, 152, 1394 + 1227]);
    expect(shape('Eine kleine Nachtmusik')).toEqual([5 + 1, 137, 830 + 761 + 766 + 2 * 598]);
    expect(shape('Symphony No. 7: Allegretto')).toEqual([12 + 1, 278, 5642]); // and the shared hall
    expect(shape('In the Hall of the Mountain King')).toEqual([14 + 1, 88, 2487]);
  });
});

describe('One bar, many chords', () => {
  const s = song('One bar, many chords'), at = (track: number, bar: number) => played(s, track).filter(n => n.start >= (bar - 1) * 4 && n.start < bar * 4);
  const chordNotes = (bar: number) => { const c = chordAt(s.chords, (bar - 1) * 4)!; return CHORDS[c.kind].notes.map(n => (c.root + n) % 12); };
  const bars = Array.from({ length: songEnd(s) / 4 }, (_, i) => i + 1);

  it('plays the root of every chord from one bar of bass, and only notes of the chord on the pad', () => {
    expect(s.tracks[1].clips.every(c => c.loop === 4)).toBe(true);
    for (const bar of bars) {
      const [low] = at(1, bar);
      if (low) expect(low.pitch % 12, `bass in bar ${bar}`).toBe(chordNotes(bar)[0]);
      for (const n of at(3, bar)) expect(chordNotes(bar), `pad in bar ${bar}`).toContain(n.pitch % 12);
    }
  });
  it('plays nothing outside its key but the raised seventh of the chord on E', () => {
    for (const i of [1, 2, 3, 4]) for (const n of played(s, i)) if (!inKey(s.key!, n.pitch)) expect(n.pitch % 12).toBe(8);
  });
});

describe('Waltz in the middle', () => {
  const s = song('Waltz in the middle'), brass = s.tracks.findIndex(t => t.name === 'Brass');
  const bars = (track: number, from: number, to: number) => played(s, track).filter(n => n.start >= beatOfBar(s, from) && n.start < beatOfBar(s, to)).map(n => [n.pitch, n.start - beatOfBar(s, from)]);

  it('plays the choruses from linked clips, the last ones a whole tone higher', () => {
    s.tracks.slice(1, 6).forEach((t, i) => { if (t.name !== 'Whistle') expect(bars(i + 1, 29, 37), t.name).toEqual(bars(i + 1, 13, 21)); });
    expect(bars(brass, 13, 21)).toHaveLength(27);
    for (const from of [54, 62]) expect(bars(brass, from, from + 8)).toEqual(bars(brass, 13, 21).map(([pitch, at]) => [pitch + 2, at]));
    expect(new Set(s.tracks[brass].clips.slice(0, 4).map(c => c.link)).size).toBe(1);
  });
  it('is in its key everywhere but over the chord of B, which leads to the new one', () => {
    s.tracks.forEach((t, i) => { if (!playsDrums(t.instrument)) for (const n of played(s, i)) if (!inKey(keyAt(s, n.start)!, n.pitch)) expect([t.name, chordAt(s.chords, n.start)!.root]).toEqual([t.name, 11]); });
  });
  it('has its bars and keys where its description says', () => {
    expect([barAt(s, beatOfBar(s, 37)).length, barAt(s, beatOfBar(s, 53)).length, barAt(s, beatOfBar(s, 54)).length]).toEqual([3, 2, 4]);
    expect(s.keys).toEqual([{ root: 4, scale: 'major', beat: beatOfBar(s, 54) }]);
    expect(placedSections(s).map(x => barAt(s, x.start).index + 1)).toEqual([1, 5, 13, 21, 29, 37, 54, 62, 70]);
  });
});

describe('Bending light', () => {
  it('plays all but the drums with WAVE, and opens the pad towards both choruses', () => {
    const s = song('Bending light'), waves = s.tracks.map(t => t.instrument.modules.find(m => m.type === 'wave'));
    expect(waves.map(Boolean)).toEqual([false, true, true, true, true, true, true]);
    const line = waves[2]!.auto!.pos, at = (bar: number) => line.find(([beat]) => beat === beatOfBar(s, bar))![1];
    for (const chorus of placedSections(s).filter(x => x.name.startsWith('Chorus'))) expect(at(barAt(s, chorus.start).index + 1)).toBe(1);
    expect(at(1)).toBe(0);
  });
});

describe('House arrangement', () => {
  it('pumps: its bass, stabs and pad duck under the kick', () => {
    const { tracks } = song('House arrangement'), kick = tracks.find(t => t.name === 'Kick')!.id;
    expect(tracks.filter(t => t.duck).map(t => [t.name, t.duck!.by])).toEqual([['Bass', kick], ['Stabs', kick], ['Pad', kick]]);
  });
});

describe('Stage lights', () => {
  const s = song('Stage lights'), slots = (t: Song['tracks'][number]) => Object.values(t.slots ?? {});
  it('has scenes of whole rounds of the same four chords, with nothing outside them', () => {
    expect(s.scenes!.map(x => x.name)).toEqual(['Intro', 'Groove', 'Verse', 'Build', 'Drop', 'Break', 'Outro', 'Jam']);
    for (const t of s.tracks) for (const c of slots(t)) {
      expect([4, 16, 32], t.name).toContain(c.length);
      expect(c.notes.filter(n => n.start < 0 || n.start + n.length > c.length + 1e-9), t.name).toEqual([]);
    }
  });
  it('has clips that fit with any other: the chords of the pad, keys and arpeggio, and the key everywhere', () => {
    for (const t of s.tracks.slice(1)) for (const c of slots(t)) for (const n of c.notes) {
      expect(inKey(s.key!, n.pitch), `${t.name} at ${n.start}`).toBe(true);
      if (t.name !== 'Lead') expect(songNotesAt(s, n.start, 'chords'), `${t.name} at ${n.start}`).toContain(n.pitch % 12);
    }
  });
  it('has them on its timeline, one after another', () => {
    expect(placedSections(s).map(x => [x.name, barAt(s, x.start).index + 1])).toEqual([['Intro', 1], ['Groove', 9], ['Verse', 17], ['Build', 25], ['Drop', 29], ['Break', 45], ['Build 2', 53], ['Drop 2', 57], ['Outro', 73]]);
    expect(songEnd(s)).toBe(76 * 4);
    expect(s.chords).toHaveLength(76);
  });
});

describe('Chance of rain', () => {
  it('has chords all along, which its QUANTs, its pad and its bass follow', () => {
    const s = song('Chance of rain'), quants = s.tracks.flatMap(t => t.instrument.modules.filter(m => m.type === 'quant'));
    expect(quants.map(m => m.params.song)).toEqual([1, 1]);
    expect(s.chords).toHaveLength(songEnd(s) / 4);
    for (const n of played(s, 2)) expect(songNotesAt(s, n.start, 'chords'), `pad at beat ${n.start}`).toContain(n.pitch % 12);
    for (const n of played(s, 1).filter(x => x.start % 4 === 0)) expect(n.pitch % 12).toBe(chordAt(s.chords, n.start)!.root);
  });
});

describe('The keys and chords of the songs', () => {
  it.each(EXAMPLE_SONGS.map(e => e.name))('%s has its key, and nearly all of its notes are in it', name => {
    const s = song(name), pitched = s.tracks.filter(t => !playsDrums(t.instrument)).flatMap(t => t.clips.flatMap(c => c.notes));
    expect(s.key).toBeDefined();
    // The movements that change key on the way have fewer; a sequencer's track holds a C whatever the key
    expect(pitched.filter(n => inKey(s.key!, n.pitch)).length / pitched.length).toBeGreaterThan(0.6);
  });

  // The melodies pass through notes between those of the chords, so not all of them are in one
  it.each([['Canon in D', 3, 1], ['Prelude in C', 0, 0.93], ['New World Symphony: Largo', 4, 0.95], ['New World Symphony: Largo', 5, 0.95], ['Greensleeves', 3, 1], ['Greensleeves', 4, 1],
    ['Neon harbour', 1, 1], ['Neon harbour', 4, 1], ['Neon harbour', 5, 1], ['House arrangement', 2, 1], ['House arrangement', 3, 1], ['House arrangement', 5, 1],
    ['Rubber ball', 3, 1], ['Rubber ball', 4, 1], ['Slow bells', 1, 1], ['Slow bells', 2, 1]] as const)('%s: track %i plays the notes of the chords', (name, track, share) => {
    const s = song(name), notes = played(s, track);
    expect(s.chords!.every(c => c.beat < songEnd(s))).toBe(true);
    expect(notes.filter(n => songNotesAt(s, n.start, 'chords')!.includes(n.pitch % 12)).length / notes.length).toBeGreaterThanOrEqual(share);
  });
});

describe('The credits of the songs', () => {
  it('say of every song that it was written by Noise Kitchen, or whose edition its notes are from', () => {
    const texts = EXAMPLE_SONGS.map(e => [e.name, e.make().desc ?? ''] as const);
    for (const [name, desc] of texts) expect(/ritten by Noise Kitchen\./.test(desc) !== /Mutopia Project/.test(desc), name).toBe(true);
  });
});

describe('songKit', () => {
  it('parts notes repeated at once, and starts phrases at their bars', () => {
    const clips = scoreClips({ phrases: ['C4 C4 D4'], order: [[0, 0], [5, 0]] }, 2);
    expect(clips.map(c => [c.start, c.length])).toEqual([[0, 4], [10, 4]]);
    expect(clips[1].notes.map(n => n.length)).toEqual([0.8, 1, 1]);
  });

  it('keeps the top line of chords, each note until the next', () => {
    expect(topLine(melody('2/ C4+E4 | 1/ - D4')).map(n => [n.pitch, n.start, n.length])).toEqual([[64, 0, 1], [62, 1, 1]]);
  });
});

describe('melody', () => {
  it('reads lengths, rests and chords', () => {
    expect(melody('1/ C4 0.5/ - F#4+A4').map(n => [n.pitch, n.start, n.length])).toEqual([[60, 0, 1], [66, 1.5, 0.5], [69, 1.5, 0.5]]);
    expect(() => melody('H4')).toThrow('Not a note');
  });

  it('reads thirds, loudness and further voices', () => {
    expect(melody('1:3/ 50% C4 C4 C4 D4 | 2/ E4').map(n => [n.pitch, n.start, n.length, n.vel])).toEqual([[60, 0, 1 / 3, 0.5], [60, 1 / 3, 1 / 3, 0.5], [60, 2 / 3, 1 / 3, 0.5], [62, 1, 1 / 3, 0.5], [64, 0, 2, 0.8]]);
  });
});

describe('the shared hall', () => {
  it.each(['Symphony No. 7: Allegretto', 'In the Hall of the Mountain King', 'Canon in D', 'Eine kleine Nachtmusik', 'New World Symphony: Largo', 'Greensleeves'])('of %s is the last track, and every other sends to it', name => {
    const s = song(name), hall = s.tracks[s.tracks.length - 1];
    expect(isEffectTrack(hall)).toBe(true);
    for (const t of s.tracks.slice(0, -1)) expect(t.sends?.[hall.id], t.name).toBeGreaterThan(0);
  });
});

describe('the lyrics of the songs', () => {
  // Each of a song's lyrics, where it has several
  const sung = EXAMPLE_SONGS.map(x => ({ name: x.name, s: x.make() })).filter(x => x.s.lyrics).flatMap(({ name, s }) => (s.lyricSets ?? [0]).map((_, i) => ({ name, s: showLyrics(s, i) })));
  it('are placed within the song, in order, with each syllable where the tune has a note', () => {
    expect(sung.map(x => x.name)).toEqual(['Greensleeves', 'Eisenherz', 'Eisenherz']);
    for (const { name, s } of sung) {
      expect(sanitizeLyrics(s.lyrics), name).toEqual(s.lyrics);
      expect(s.lyrics!.every(l => !isSung(l) || (l.beat !== undefined && l.beat < songEnd(s))), name).toBe(true);
      const starts = s.tracks.flatMap((_, i) => played(s, i)).map(n => n.start);
      const apart = s.lyrics!.flatMap(l => (l.words ?? []).filter(([, b]) => !starts.some(t => Math.abs(t - l.beat! - b) < 1e-3)).map(([at]) => `${l.text} at ${at}`));
      expect(apart, name).toEqual([]);
    }
  });
});
