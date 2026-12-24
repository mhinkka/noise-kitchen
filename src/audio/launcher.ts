// Keeps what is launched from the grid of clips (core/launch.ts), and remembers the performance. The transport asks it what each track plays, and
// tells it when a beat has come. Whoever launches, the grid, the pads of a controller or the piano roll, comes here.
import { barAt, type Bars } from '../core/bars';
import {
  dueBeat, fromStill, isLaunched, isOver, LATE, launchedBy, launchedClip, launchPlace, NOTHING, pressBack, pressClip, pressScene, pressStop, remembered,
  type LaunchChange, type LaunchPlace, type LaunchState, type LaunchWhen, type Performance,
} from '../core/launch';
import { hasSlots } from '../core/launchGrid';
import type { Clip, Song } from '../core/song';

/** What the launcher needs of the transport. */
export interface LaunchClock {
  readonly playing: boolean;
  readonly bpm: number;
  readonly bars: Bars;
  readonly atEnd: boolean;
  /** A stretch that plays by itself, which launching ends. */
  readonly passage: unknown;
  stop(): void;
  position(): number;
  /** The beat a launch really goes to, as the song may have gone back at its loop already; and at the latest beat not handed out yet. */
  placed(p: LaunchPlace): LaunchPlace;
  /** Starts the song at a beat, with what is launched, after so many beats of counting in. */
  begin(beat: number, countIn?: number): void;
  /** What is launched or waits has changed, maybe for a beat whose notes are handed out already. */
  relaunch(): void;
}

/** What is launched now, and what was. */
export class Launcher {
  private st: LaunchState = NOTHING;
  private song?: Song;
  private past?: Performance;
  /** Whether what is launched now is still being remembered. */
  private going = false;
  private readonly listeners = new Set<() => void>();
  /** When what is pressed starts. */
  private when: LaunchWhen = 'bar';
  /** Sets when what is launched starts. */
  startOn(when: LaunchWhen) { this.when = when; }

  constructor(private readonly clock: LaunchClock) {}

  /** What is launched and waits: the same object until that changes. */
  readonly state = () => this.st;
  /** What was played since launching began from a standstill, if anything. It is kept until the next time. */
  readonly performance = () => this.past;
  /** Calls cb when either changes. Returns a function that stops listening. */
  readonly subscribe = (cb: () => void) => { this.listeners.add(cb); return () => { this.listeners.delete(cb); }; };
  private set(st: LaunchState) {
    if (st === this.st) return;
    this.st = st;
    this.listeners.forEach(cb => cb());
  }

  /** Whether anything is launched, or waits to be. */
  get active() { return isLaunched(this.st); }
  /** Whether a track has left its timeline. */
  has(trackId: string) { return !!this.st.tracks[trackId]?.now; }
  /** The beat where launching began. */
  get home() { return this.past?.from ?? 0; }

  /** Takes over a changed song. Tracks that are gone play no more. */
  setSong(s: Song) {
    this.song = s;
    const ids = Object.keys(this.st.tracks), left = ids.filter(id => s.tracks.some(t => t.id === id));
    if (left.length < ids.length) this.set({ ...this.st, tracks: Object.fromEntries(left.map(id => [id, this.st.tracks[id]])) });
  }

  /** The clips a track plays in place of those on its timeline, or undefined while it plays that. */
  clipsOf(trackId: string): readonly Clip[] | undefined {
    const now = this.st.tracks[trackId]?.now;
    if (!now) return undefined;
    const slot = now.scene && this.song?.tracks.find(t => t.id === trackId)?.slots?.[now.scene];
    return slot ? [launchedClip(slot, now.start)] : [];
  }

  /** How far a track is in the clip it plays, in beats from the start of its round; undefined if it plays none. */
  phase(trackId: string, beat = this.clock.position()): number | undefined {
    const now = this.st.tracks[trackId]?.now, clip = now?.scene && this.clipsOf(trackId)?.[0];
    return clip && this.clock.playing ? Math.max(0, beat - clip.start) % clip.loop! : undefined;
  }

  /** The next beat where something changes, if any. */
  due() { return this.active && this.song ? dueBeat(this.st, this.song) : undefined; }

  /** A beat has come: what waited for it plays from now on. Returns the tracks it changed. */
  advance(beat: number): LaunchChange[] {
    const { state, changes, scene } = launchedBy(this.st, beat, this.song);
    if (this.past && this.going) this.past = remembered(this.past, changes, scene);
    this.set(state);
    if ((!this.active || this.over) && this.past) { this.going = false; this.past = { ...this.past, to: beat }; }
    return changes;
  }

  /** Whether all that was launched has ended and nothing else plays, so that the song can stop. */
  get over() { return !!this.song && isOver(this.st, this.song); }

  /** The song has stopped or gone elsewhere at a beat: nothing is launched any more. */
  end(beat: number) {
    if (this.past && this.going) this.past = { ...this.past, to: Math.max(this.past.from, beat) };
    this.going = false;
    this.set(NOTHING);
  }

  /** The performance has been put into the song, or is not wanted. */
  forget() {
    if (!this.past || this.going) return;
    this.past = undefined;
    this.listeners.forEach(cb => cb());
  }

  /** Presses the place of a track in a scene (see pressClip). countIn: how many beats are counted in, if nothing plays yet. */
  clip(trackId: string, scene: string, countIn = 0) { this.press((st, s, at) => pressClip(st, s, trackId, scene, at), countIn); }
  /** Where what is pressed now would start. */
  placeNow(): LaunchPlace { return this.clock.placed(launchPlace(this.clock.bars, this.when, this.clock.position(), LATE * this.clock.bpm / 60)); }
  /** Starts the clip that a track plays anew at a place, as one that was recorded and goes round from there. */
  again(trackId: string, at: LaunchPlace) {
    const mine = this.st.tracks[trackId];
    if (!mine?.now?.scene || !this.clock.playing) return;
    this.set({ ...this.st, tracks: { ...this.st.tracks, [trackId]: { ...mine, next: { ...at, scene: mine.now.scene } } } });
    this.clock.relaunch();
  }
  /** Presses a scene. */
  scene(id: string) { this.press((st, s, at) => pressScene(st, s, id, at)); }
  /** Stops every launched clip. */
  stop() { if (this.active) this.press(pressStopOf); }
  /** Gives a track, or all, back to the timeline. */
  back(trackId?: string) { if (this.active) this.press((st, _s, at) => pressBack(st, at, trackId)); }

  private press(fn: (st: LaunchState, s: Song, at: LaunchPlace) => LaunchState, countIn = 0) {
    const { song: s, clock } = this;
    if (!s || !hasSlots(s)) return;
    if (clock.passage) clock.stop();
    if (!clock.playing) {
      // From a standstill only what was pressed is heard, from the bar the song stands in
      const at = clock.atEnd ? 0 : barAt(clock.bars, clock.position() + 1e-6).start, st = fromStill(s, x => fn(x, s, { at, start: at }), at);
      if (!Object.values(st.tracks).some(t => t.now?.scene)) return;
      this.past = { from: at, to: at, tracks: Object.fromEntries(Object.entries(st.tracks).map(([track, t]) => [track, [{ track, from: at, now: t.now }]])), scenes: st.scene ? [st.scene] : [] };
      this.going = true;
      this.set(st);
      clock.begin(at, countIn);
      return;
    }
    const place = this.placeNow(), st = fn(this.st, s, place);
    if (st === this.st) return;
    // Launching over the timeline begins a performance, or goes on with the last one if the song has not gone back since
    if (!this.active) { this.past = this.past && this.past.to <= place.at ? this.past : { from: place.at, to: place.at, tracks: {}, scenes: [] }; this.going = true; }
    this.set(st);
    clock.relaunch();
  }
}

const pressStopOf = (st: LaunchState, _s: Song, at: LaunchPlace) => pressStop(st, at);
