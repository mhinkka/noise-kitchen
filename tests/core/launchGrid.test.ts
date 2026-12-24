// The grid of clips to launch: scenes, the clips in them, making it from the sections, and that it is kept wherever a song goes.
import { describe, expect, it } from 'vitest';
import { linkedTo } from '../../src/core/clipLinks';
import { clipWithin } from '../../src/core/clipCut';
import {
  addScene, asSlot, changeScene, copyScene, moveScene, moveSlot, placedSlot, putSlot, removeScene, removeSlots, sceneName, scenesFromSections, scenesOf, slotLength, slotOf, slotPlace,
} from '../../src/core/launchGrid';
import { launchedClip } from '../../src/core/launch';
import { placedSections } from '../../src/core/sections';
import { duplicateTrack, makeClip, MAX_SCENES, putClip, sanitizeSong, songFromPatch, type Clip, type Note, type Song } from '../../src/core/song';
import { trackNotes, harmonyOf, notesStarting } from '../../src/core/songPlayback';
import { compactSong, expandSong, freshSong } from '../../src/core/songShare';
import { samplesOfSong } from '../../src/core/sampleUse';
import { transposeSong } from '../../src/core/songKey';
import { copyTrack, sanitizeCopied } from '../../src/core/trackCopy';
import { EXAMPLE_SONGS } from '../../src/songs';

const n = (pitch: number, start: number, length = 1): Note => ({ pitch, start, length, vel: 0.8 });
const song = (): Song => { const s = songFromPatch({ modules: [], cables: [] }); return addScene(addScene(s, 'Verse', undefined, 'a'), undefined, undefined, 'b'); };
const clip = (over: Partial<Clip> = {}): Clip => ({ ...makeClip(8, 4, [n(60, 0), n(62, 2)]), ...over });

describe('scenes', () => {
  it('go by their name or number, and keep their clips when they move', () => {
    const s = song(), t = s.tracks[0].id, withClip = putSlot(s, t, 'a', clip());
    expect(scenesOf(s).map(x => sceneName(s, x.id))).toEqual(['Verse', 'Scene 2']);
    const moved = moveScene(withClip, 'a', 5);
    expect(scenesOf(moved).map(x => x.id)).toEqual(['b', 'a']);
    expect(slotOf(moved, t, 'a')).toBeDefined();
    expect(scenesOf(removeScene(moved, 'a'))).toHaveLength(1);
    expect(removeScene(moved, 'a').tracks[0].slots).toBeUndefined();
    expect(changeScene(s, 'a', { name: '', rounds: 200 }).scenes![0]).toEqual({ id: 'a', rounds: 64 });
  });
  it('are copied with their clips, which have ids of their own', () => {
    const s = putSlot(song(), song().tracks[0].id, 'a', clip()), own = putSlot(s, s.tracks[0].id, 'a', clip()), out = copyScene(own, 'a');
    expect(scenesOf(out).map(x => sceneName(out, x.id))).toEqual(['Verse', 'Verse 2', 'Scene 3']);
    const ids = Object.values(out.tracks[0].slots!).map(c => c.id);
    expect(new Set(ids).size).toBe(2);
  });
  it('are no more than a song may have', () => {
    let s = song();
    for (let i = 0; i < 40; i++) s = addScene(s);
    expect(scenesOf(s)).toHaveLength(MAX_SCENES);
  });
});

describe('clips to launch', () => {
  it('start at the first beat and are one round long', () => {
    const s = song();
    expect(asSlot(s, clip())).toMatchObject({ start: 0, length: 4 });
    expect(asSlot(s, clip({ length: 16, loop: 4 }))).toMatchObject({ start: 0, length: 4 });
    // Rounds that do not come out even are written out
    const odd = asSlot(s, clip({ length: 6, loop: 4 }));
    expect(odd.length).toBe(6);
    expect(odd.notes.map(x => x.start)).toEqual([0, 2, 4]);
  });
  it('change places, so that none is lost', () => {
    const base = song(), t = base.tracks[0].id, one = clip(), two = clip();
    const s = putSlot(putSlot(base, t, 'a', one), t, 'b', two), out = moveSlot(s, one.id, t, 'b');
    expect(slotOf(out, t, 'b')!.id).toBe(one.id);
    expect(slotOf(out, t, 'a')!.id).toBe(two.id);
    expect(removeSlots(out, [one.id, two.id]).tracks[0].slots).toBeUndefined();
    expect(slotPlace(out, two.id)).toMatchObject({ trackId: t, sceneId: 'a' });
  });
  it('go back to the timeline as a clip that repeats when it is made longer', () => {
    const c = placedSlot(asSlot(song(), clip()), 32);
    expect(c).toMatchObject({ start: 32, length: 4, loop: 4 });
  });
  it('can be made shorter without losing notes', () => {
    const c = asSlot(song(), clip());
    expect(slotLength(slotLength(c, 2), 4).notes).toEqual(c.notes);
  });
  it('are kept by files, links, copies and fresh ids, and are linked, transposed and searched for samples as others are', () => {
    const base = song(), t = base.tracks[0].id, take = { sample: 'smp-x', at: 0, secs: 2 };
    let s = putSlot(putClip(base, t, clip({ link: 'l' })), t, 'a', clip({ link: 'l' }));
    s = putSlot(s, t, 'b', { ...clip({ kind: 'audio', notes: [], audio: take }) });
    expect(sanitizeSong(JSON.parse(JSON.stringify(s)))).toEqual(s);
    const back = expandSong(JSON.parse(JSON.stringify(compactSong(s))))!;
    expect(Object.keys(back.tracks[0].slots!)).toEqual(['a', 'b']);
    expect(back.tracks[0].slots!.a.notes).toEqual(slotOf(s, t, 'a')!.notes);
    expect(linkedTo(s, s.tracks[0].clips[0])).toHaveLength(1);
    expect(samplesOfSong(s).has('smp-x')).toBe(true);
    expect(slotOf(transposeSong(s, 2), t, 'a')!.notes[0].pitch).toBe(62);
    expect(slotOf(transposeSong(s, 2, 0, 100), t, 'a')!.notes[0].pitch).toBe(60);
    const fresh = freshSong(s);
    expect(fresh.tracks[0].slots!.a.id).not.toBe(slotOf(s, t, 'a')!.id);
    const twice = duplicateTrack(s, t);
    expect(Object.keys(twice.tracks[1].slots!)).toEqual(['a', 'b']);
    expect(twice.tracks[1].slots!.a.id).not.toBe(slotOf(s, t, 'a')!.id);
    const copied = sanitizeCopied(JSON.parse(JSON.stringify(copyTrack(s, t))));
    expect(copied?.kind === 'track' && Object.keys(copied.track.slots!)).toEqual(['a', 'b']);
  });
  it('without a scene are dropped as a song is read', () => {
    const s = { ...putSlot(song(), song().tracks[0].id, 'a', clip()) }, own = putSlot(s, s.tracks[0].id, 'a', clip());
    expect(sanitizeSong({ ...own, scenes: [{ id: 'b' }] })!.tracks[0].slots).toBeUndefined();
  });
});

describe('scenes from the sections', () => {
  it('play, launched in their order, what the timeline of every example song plays', () => {
    const wrong: string[] = [];
    for (const e of EXAMPLE_SONGS) {
      const s = e.make();
      if (!s.sections) continue;
      const { song: out } = scenesFromSections({ ...s, scenes: undefined, tracks: s.tracks.map(({ slots: _s, ...t }) => t) });
      const text = (ns: { pitch: number; start: number; end: number }[], from: number) => ns.map(x => [x.start, x.end].map(b => Math.round((b - from) * 1e3 + 0.01)).join(' ') + ` ${x.pitch}`).sort().join('\n');
      placedSections(s).slice(0, MAX_SCENES).forEach((at, i) => {
        for (const t of out.tracks) {
          // As the timeline is heard when it is cut at the edges of the section, where long notes start again
          const cut = t.clips.flatMap(c => clipWithin(c, { from: at.start, to: at.end }, s, t)), plays = { ...t, clips: cut };
          const own = notesStarting(cut, at.start, at.end, harmonyOf(s, plays)), slot = t.slots?.[scenesOf(out)[i].id];
          const launched = slot ? trackNotes({ ...s, chords: undefined }, { ...t, clips: [launchedClip(slot, 0)] }, 0, at.length) : [];
          if (text(own, at.start) !== text(launched, 0)) wrong.push(`${s.name}: ${at.name}, ${t.instrument.name}`);
        }
      });
    }
    expect(wrong).toEqual([]);
  });
});
