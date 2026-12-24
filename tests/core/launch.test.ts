// The rules of launching: when a press starts, and what it does to what plays and waits.
import { describe, expect, it } from 'vitest';
import {
  dueBeat, fromStill, isOver, launchedBy, launchPlace, NOTHING, pressBack, pressClip, pressScene, sceneState, slotState, type LaunchState,
} from '../../src/core/launch';
import { addScene, changeScene, putSlot } from '../../src/core/launchGrid';
import { addTrack, makeClip, putClip, songFromPatch, type Song } from '../../src/core/song';

const line = (at: number) => ({ at, start: at });
/** Two tracks, A and B, of which A has clips in both scenes and B only in the first; and one that plays nothing. */
function make(): { s: Song; a: string; b: string } {
  let s = songFromPatch({ modules: [], cables: [] });
  for (let i = 0; i < 2; i++) s = addTrack(s, { modules: [], cables: [] });
  s = addScene(addScene(s, 'One', undefined, 'one'), 'Two', undefined, 'two');
  const [a, b] = s.tracks.map(t => t.id);
  for (const [t, scene, beats] of [[a, 'one', 4], [a, 'two', 4], [b, 'one', 8]] as const) s = putSlot(s, t, scene, makeClip(0, beats));
  return { s: putClip(s, a, makeClip(0, 8)), a, b };
}
const bars = { beatsPerBar: 4 };

describe('a press', () => {
  it('starts at the next bar, or at the one just passed if it comes a little late', () => {
    expect(launchPlace(bars, 'bar', 5, 0.2)).toEqual(line(8));
    expect(launchPlace(bars, 'bar', 8, 0.2)).toEqual(line(8));
    expect(launchPlace(bars, 'bar', 8.1, 0.2)).toEqual(line(8));
    expect(launchPlace(bars, 'bar', 8.3, 0.2)).toEqual(line(12));
    expect(launchPlace(bars, 'bars2', 9, 0.2)).toEqual(line(16));
    expect(launchPlace(bars, 'bars4', 9, 0.2)).toEqual(line(16));
    expect(launchPlace(bars, 'beat', 9.5, 0.2)).toEqual(line(10));
    expect(launchPlace(bars, 'now', 9.5, 0.2)).toEqual({ at: 9.5, start: 8 });
  });
  it('counts bars that change their length', () => {
    const odd = { beatsPerBar: 4, meters: [{ beat: 8, beatsPerBar: 3 }] };
    expect(launchPlace(odd, 'bar', 9, 0.2)).toEqual(line(11));
    expect(launchPlace(odd, 'bars2', 9, 0.2)).toEqual(line(14));
    expect(launchPlace(odd, 'beat', 10.5, 0.2)).toEqual(line(11));
  });
});

describe('clips', () => {
  const { s, a, b } = make();
  const play = (st: LaunchState, beat: number) => launchedBy(st, beat, s).state;
  it('wait, play, change and stop', () => {
    let st = pressClip(NOTHING, s, a, 'one', line(4));
    expect([slotState(st, s, a, 'one'), slotState(st, s, a, 'two'), slotState(st, s, b, 'two'), dueBeat(st, s)]).toEqual(['waits', 'still', 'empty', 4]);
    // Pressed again while it waits, it is taken back
    expect(pressClip(st, s, a, 'one', line(4))).toEqual(NOTHING);
    st = play(st, 4);
    expect([slotState(st, s, a, 'one'), dueBeat(st, s)]).toEqual(['plays', undefined]);
    // Another clip of the track takes its place; pressing the one that plays keeps it
    st = pressClip(st, s, a, 'two', line(8));
    expect([slotState(st, s, a, 'one'), slotState(st, s, a, 'two')]).toEqual(['stops', 'waits']);
    expect(slotState(pressClip(st, s, a, 'one', line(8)), s, a, 'one')).toBe('plays');
    st = pressClip(play(st, 8), s, a, 'two', line(12));
    expect(slotState(st, s, a, 'two')).toBe('stops');
    st = play(st, 12);
    expect(st.tracks[a].now).toEqual(line(12));
  });
  it('that are not there do nothing, or stop what was launched on the track', () => {
    expect(pressClip(NOTHING, s, b, 'two', line(4))).toBe(NOTHING);
    expect(slotState(pressClip(play(pressClip(NOTHING, s, b, 'one', line(0)), 0), s, b, 'two', line(4)), s, b, 'one')).toBe('stops');
  });
  it('go back to the timeline', () => {
    const st = play(pressClip(NOTHING, s, a, 'one', line(4)), 4), back = pressBack(st, line(8));
    expect(slotState(back, s, a, 'one')).toBe('stops');
    expect(play(back, 8)).toEqual(NOTHING);
    expect(launchedBy(back, 8, s).changes).toEqual([{ track: a, from: 8 }]);
  });
});

describe('a scene', () => {
  const { s, a, b } = make();
  it('is for all tracks with clips: those without one in it fall silent', () => {
    const st = launchedBy(pressScene(NOTHING, s, 'two', line(4)), 4, s).state;
    expect(Object.keys(st.tracks).sort()).toEqual([a, b].sort());
    expect(st.tracks[a].now?.scene).toBe('two');
    expect(st.tracks[b].now).toEqual(line(4));
    expect(sceneState(st, s, 'two')).toBe('plays');
    const stopped = launchedBy(pressScene(st, s, 'two', line(8)), 8, s).state;
    expect(stopped.scene).toBeUndefined();
    expect(isOver(stopped, s)).toBe(true);
  });
  it('that waits is taken back by a second press', () => {
    const st = launchedBy(pressScene(NOTHING, s, 'one', line(4)), 4, s).state, waiting = pressScene(st, s, 'two', line(8));
    expect([sceneState(waiting, s, 'one'), sceneState(waiting, s, 'two')]).toEqual(['stops', 'waits']);
    expect(pressScene(waiting, s, 'two', line(8))).toEqual(st);
  });
  it('goes on to the next after its rounds, and stops after the last', () => {
    const x = changeScene(changeScene(s, 'one', { rounds: 2 }), 'two', { rounds: 1 });
    let st = launchedBy(pressScene(NOTHING, x, 'one', line(0)), 0, x).state;
    expect(dueBeat(st, x)).toBe(16); // two rounds of its longest clip
    st = launchedBy(st, 16, x).state;
    expect(st.scene).toEqual({ id: 'two', at: 16 });
    expect(dueBeat(st, x)).toBe(20);
    st = launchedBy(st, 20, x).state;
    expect(isOver(st, x)).toBe(true);
    expect(dueBeat(st, x)).toBeUndefined();
  });
  it('waits for a press rather than going on by itself', () => {
    const x = changeScene(s, 'one', { rounds: 1 }), st = launchedBy(pressScene(NOTHING, x, 'one', line(0)), 0, x).state;
    expect(dueBeat(pressScene(st, x, 'two', line(4)), x)).toBe(4);
  });
});

it('from a standstill only what was pressed is heard', () => {
  const { s, a, b } = make(), st = fromStill(s, x => pressClip(x, s, b, 'one', line(4)), 4);
  expect(st.tracks[b].now).toEqual({ ...line(4), scene: 'one' });
  expect(st.tracks[a].now).toEqual(line(4));
});
