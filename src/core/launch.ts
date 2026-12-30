// The rules of launching clips from the grid (core/launchGrid.ts): which clip each track plays in place of its timeline, which waits and for which
// beat, and what a press does to that. None of it is in the song, nor in its undo history, as with playing itself. audio/launcher.ts keeps the state,
// and audio/transport.ts plays it. Pure rules. See decision 116.
import { barAt, barOf, type Bars } from './bars';
import { sceneName, scenesOf } from './launchGrid';
import { allClips } from './slots';
import { MAX_BEAT, type Clip, type Song } from './song';

/** Slack for comparing beats. */
const HAIR = 1e-6;

/** When what is pressed starts: at the next line of so many bars, at the next beat, or at once. */
export type LaunchWhen = 'bar' | 'bars2' | 'bars4' | 'beat' | 'now';
/** The choices, with their names. */
export const LAUNCH_WHEN: readonly { id: LaunchWhen; label: string; at: string }[] = [
  { id: 'bar', label: 'Next bar', at: 'at the next bar' }, { id: 'bars2', label: '2 bars', at: 'at the next even 2 bars' }, { id: 'bars4', label: '4 bars', at: 'at the next even 4 bars' },
  { id: 'beat', label: 'Next beat', at: 'at the next beat' }, { id: 'now', label: 'At once', at: 'at once' },
];
/** When a press counts, in words that end a sentence: "at the next bar". */
export const launchAt = (when: LaunchWhen) => LAUNCH_WHEN.find(w => w.id === when)!.at;
/** How late a press may come and still count for the line just passed, in seconds. */
export const LATE = 0.1;

/** Where a launch goes: heard from beat `at`, with its first round from beat `start`, which is earlier when it starts in the middle of a bar, to be in time with it. */
export interface LaunchPlace { at: number; start: number }

/** Where something pressed at a beat starts. late: how many beats a press may come too late. */
export function launchPlace(bars: Bars, when: LaunchWhen, beat: number, late: number): LaunchPlace {
  const bar = barAt(bars, beat + HAIR);
  if (when === 'now') return { at: Math.max(beat, bar.start), start: bar.start };
  const line = (at: number) => ({ at, start: at });
  if (when === 'beat') {
    const last = bar.start + Math.floor(beat + HAIR - bar.start);
    return line(beat - last <= Math.max(late, HAIR) ? last : Math.min(bar.end, last + 1));
  }
  const many = when === 'bars4' ? 4 : when === 'bars2' ? 2 : 1, first = bar.index - bar.index % many, last = barOf(bars, first).start;
  return line(beat - last <= Math.max(late, HAIR) ? last : barOf(bars, first + many).start);
}

/** What a track plays in place of its timeline: its clip in a scene, or nothing without one. */
export interface Launched extends LaunchPlace { scene?: string }
/** What waits for its beat on a track. back: it goes back to its timeline. */
export interface Waiting extends Launched { back?: true }

/** What is launched. tracks: those that have left the timeline, or are about to; scene: the one launched as a whole, and from which beat; next: the one that waits. */
export interface LaunchState {
  tracks: Readonly<Record<string, { now?: Launched; next?: Waiting }>>;
  scene?: { id: string; at: number };
  next?: { id: string; at: number };
}
/** Nothing is launched. */
export const NOTHING: LaunchState = { tracks: {} };

/** Whether anything is launched or waits to be. */
export const isLaunched = (st: LaunchState) => Object.keys(st.tracks).length > 0;

/** The state with what waits on some tracks changed: fn gives it, or undefined for nothing. */
function waitingOn(st: LaunchState, ids: readonly string[], fn: (id: string, now?: Launched) => Waiting | undefined): LaunchState {
  const tracks = { ...st.tracks };
  for (const id of ids) {
    const now = tracks[id]?.now, next = fn(id, now);
    if (now || next) tracks[id] = { ...(now ? { now } : {}), ...(next ? { next } : {}) }; else delete tracks[id];
  }
  return { ...st, tracks };
}
const without = ({ next: _next, ...st }: LaunchState): LaunchState => st;

/** The tracks that a scene is for: all that have clips of their own. One without any plays nothing that a scene could change. */
const playing = (s: Song) => s.tracks.filter(t => allClips(t).length).map(t => t.id);

/**
 * A press on the place of a track in a scene. What waits there is taken back, what plays there stops, and any other clip there starts. An empty place
 * stops what was launched on the track.
 */
export function pressClip(st: LaunchState, s: Song, trackId: string, scene: string, at: LaunchPlace): LaunchState {
  const { now, next } = st.tracks[trackId] ?? {}, one = [trackId], clip = s.tracks.find(t => t.id === trackId)?.slots?.[scene];
  if (next && !next.back && next.scene === scene) return waitingOn(st, one, () => undefined);
  if (now && now.scene === scene) return waitingOn(st, one, () => (next ? undefined : { ...at }));
  if (!clip) return now?.scene ? waitingOn(st, one, () => ({ ...at })) : next ? waitingOn(st, one, () => undefined) : st;
  return waitingOn(st, one, () => ({ ...at, scene }));
}

/** Every track starts its clip in a scene, or falls silent if it has none there. */
const startScene = (st: LaunchState, s: Song, id: string, at: LaunchPlace): LaunchState => ({
  ...waitingOn(st, playing(s), t => ({ ...at, ...(s.tracks.find(x => x.id === t)!.slots?.[id] ? { scene: id } : {}) })), next: { id, at: at.at },
});

/** Every launched track falls silent. */
const silence = (st: LaunchState, at: LaunchPlace): LaunchState => without(waitingOn(st, Object.keys(st.tracks), () => ({ ...at })));

/** A press on a scene: it starts on all tracks. Pressed again while it waits it is taken back, and while it plays all clips stop. */
export function pressScene(st: LaunchState, s: Song, id: string, at: LaunchPlace): LaunchState {
  if (st.next?.id === id) return without(waitingOn(st, Object.keys(st.tracks), () => undefined));
  if (st.scene?.id === id && !st.next) return silence(st, at);
  return scenesOf(s).some(x => x.id === id) ? startScene(st, s, id, at) : st;
}

/** Stops every launched clip. */
export const pressStop = (st: LaunchState, at: LaunchPlace): LaunchState => (isLaunched(st) ? silence(st, at) : st);

/** Gives a track, or all, back to the timeline. */
export const pressBack = (st: LaunchState, at: LaunchPlace, trackId?: string): LaunchState => {
  const out = waitingOn(st, trackId === undefined ? Object.keys(st.tracks) : [trackId], (_, now) => (now ? { ...at, back: true } : undefined));
  return trackId === undefined ? without(out) : out;
};

/** What a press does where nothing plays yet: only what was pressed is heard, from the start, and every other track is silent. */
export function fromStill(s: Song, press: (st: LaunchState) => LaunchState, at: number): LaunchState {
  const quiet: LaunchState = { tracks: Object.fromEntries(playing(s).map(id => [id, { now: { at, start: at } }])) };
  return launchedBy(press(quiet), at).state;
}

/** How long a scene lasts, in beats: so many rounds of its longest clip, or bars if it has none. Undefined for one that goes on until another is launched. */
export function sceneLength(s: Song, id: string): number | undefined {
  const rounds = scenesOf(s).find(x => x.id === id)?.rounds;
  return rounds && rounds * roundLength(s, id);
}
/** The length of a scene's longest clip, in beats, or of a bar. */
export const roundLength = (s: Song, id: string): number => Math.max(0, ...s.tracks.map(t => t.slots?.[id]?.length ?? 0)) || s.beatsPerBar;

/** The state in which the scene that plays goes on to the next one by itself, or stops after the last, if it lasts only some rounds and nothing else waits. */
function goingOn(st: LaunchState, s: Song): LaunchState {
  const { scene } = st, length = scene && !st.next && sceneLength(s, scene.id);
  if (!scene || !length || !Object.values(st.tracks).some(t => t.now?.scene === scene.id)) return st;
  const at = scene.at + length, all = scenesOf(s), then = all[all.findIndex(x => x.id === scene.id) + 1], place = { at, start: at };
  return then ? startScene(st, s, then.id, place) : silence(st, place);
}

/** The next beat at which something changes, if anything waits. */
export function dueBeat(st: LaunchState, s: Song): number | undefined {
  const waits = (x: LaunchState) => Object.values(x.tracks).flatMap(t => (t.next ? [t.next.at] : []));
  const own = waits(st), { scene } = st, length = scene && !st.next ? sceneLength(s, scene.id) : undefined;
  // One made shorter while it plays has its end behind it, and goes on at the next one
  const end = scene && length && goingOn(st, s) !== st ? scene.at + length : undefined, all = [...own, ...(end === undefined ? [] : [end])];
  return all.length ? Math.min(...all) : undefined;
}

/** What has changed on a track, and from which beat on. */
export interface LaunchChange { track: string; from: number; now?: Launched }

/** The state once a beat has come: what waited for it plays. changes: on which tracks. */
export function launchedBy(st: LaunchState, beat: number, s?: Song): { state: LaunchState; changes: LaunchChange[]; scene?: { id: string; at: number } } {
  const due = (x?: { at: number }) => !!x && x.at <= beat + HAIR, end = s && st.scene && sceneLength(s, st.scene.id);
  const from = s && end && st.scene!.at + end <= beat + HAIR ? goingOn(st, s) : st;
  const tracks: Record<string, { now?: Launched; next?: Waiting }> = {}, changes: LaunchChange[] = [];
  for (const [track, x] of Object.entries(from.tracks)) {
    if (!x.next || !due(x.next)) { tracks[track] = x; continue; }
    const { back, ...now } = x.next;
    if (!back) tracks[track] = { now };
    changes.push({ track, from: now.at, ...(back ? {} : { now }) });
  }
  const { next, scene, ...rest } = from, started = next && due(next) ? next : undefined, plays = started ?? scene;
  // A scene of which nothing is left plays no more
  const left = plays && (started || Object.values(tracks).some(t => t.now?.scene === plays.id));
  return { state: { ...rest, tracks, ...(left ? { scene: plays } : {}), ...(next && !started ? { next } : {}) }, changes, ...(started ? { scene: started } : {}) };
}

/** Whether everything launched is silent for good, with no track left on the timeline to go on: then the song can stop. */
export const isOver = (st: LaunchState, s: Song) =>
  isLaunched(st) && Object.values(st.tracks).every(t => t.now && !t.now.scene && !t.next) && s.tracks.every(t => !t.clips.length || !!st.tracks[t.id]);

/** A clip of the grid as it is heard once launched: an ordinary clip that repeats from where it was launched, until something else is. */
export function launchedClip(slot: Clip, start: number, length = MAX_BEAT): Clip {
  return { ...slot, start, length, loop: slot.loop && slot.loop < slot.length ? slot.loop : slot.length };
}

/** What is going on in a place of the grid. */
export type SlotState = 'empty' | 'still' | 'waits' | 'plays' | 'stops';

/** The state of a track's place in a scene. */
export function slotState(st: LaunchState, s: Song, trackId: string, scene: string): SlotState {
  const { now, next } = st.tracks[trackId] ?? {}, clip = s.tracks.find(t => t.id === trackId)?.slots?.[scene];
  if (!clip) return 'empty';
  if (next && !next.back && next.scene === scene) return 'waits';
  return now?.scene === scene ? (next ? 'stops' : 'plays') : 'still';
}

/** The state of a whole scene. */
export function sceneState(st: LaunchState, s: Song, id: string): SlotState {
  if (st.next?.id === id) return 'waits';
  if (st.scene?.id === id) return st.next || Object.values(st.tracks).every(t => t.next) ? 'stops' : 'plays';
  return s.tracks.some(t => t.slots?.[id]) ? 'still' : 'empty';
}

/** What plays, in a few words, for the grid and the display of a controller. */
export function launchedText(st: LaunchState, s: Song): string {
  if (st.scene) return sceneName(s, st.scene.id);
  const n = Object.values(st.tracks).filter(t => t.now?.scene).length;
  return n ? `${n} ${n === 1 ? 'clip' : 'clips'}` : '';
}

// ---------------------------------------------------------------------------------------------------
// What was played

/** A performance: what was launched, from its first beat to its last. tracks: what each played from which beat on, in order; without `now` its timeline. scenes: those launched as a whole. */
export interface Performance {
  from: number; to: number;
  tracks: Readonly<Record<string, readonly LaunchChange[]>>;
  scenes: readonly { id: string; at: number }[];
}

/** The performance with what has just changed. */
export function remembered(p: Performance, changes: readonly LaunchChange[], scene?: { id: string; at: number }): Performance {
  const tracks: Record<string, readonly LaunchChange[]> = { ...p.tracks };
  for (const c of changes) tracks[c.track] = [...(tracks[c.track] ?? []).filter(x => x.from < c.from - HAIR), c];
  return { ...p, to: Math.max(p.to, ...changes.map(c => c.from)), tracks, scenes: scene ? [...p.scenes.filter(x => x.at < scene.at - HAIR), scene] : p.scenes };
}
