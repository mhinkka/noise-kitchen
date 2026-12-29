// Telling from the microphone's level when someone begins to play or sing, for a recording that starts by itself, and where in the song that
// is. The metronome may be heard in the microphone too, so what comes with a click counts only when it is much louder than the clicks alone. Pure rules.
import { barLineFrom, type Bars } from './bars';
import { beatsIn, type Tempo } from './songTime';

/** The least level (RMS) that counts as sound, about −40 dB, and how many times louder than the room it has to be. */
const LEAST = 0.01, OVER_ROOM = 4;
/** How much louder than the clicks alone a sound must be while one is heard, and how many clicks must have been heard to know that. */
const OVER_CLICK = 2.5, KNOWN_CLICKS = 4, CLICKS_KEPT = 8;
/** How quickly the level of the room is taken to fall and to rise, for each level given. */
const FALL = 0.1, RISE = 0.002;
/** How much louder than the song from the speakers a sound must be, how many levels it takes to know how much of the song is heard, how quickly that is learnt, and the least level of the song that counts. */
const OVER_SONG = 3, KNOWN_SONG = 60, LEARNT = 1.01, SONG_LEAST = 0.003;
/** A sound is as many loud levels as this within so many seconds; its beginning is looked for so far back. */
const LOUD = 3, WITHIN = 0.1, BACK = 0.35;
/** How long a click is heard in a room, in seconds, and how much sooner than expected it may come. */
const CLICK_RINGS = 0.25, CLICK_EARLY = 0.04;
/** How much before a bar line a sound may come and still be meant for that bar, in beats. */
const RUSHED = 0.25;
const HAIR = 1e-6;

/** The metronome at some moment: the beats it has counted, how long its bars are, in beats, and its tempo. */
export interface ClickPlace { beat: number; bar: number; bpm: number }

/** The time of the click that is heard at time t, if one is, with the metronome at place then. */
export function clickHeard(t: number, { beat, bar, bpm }: ClickPlace): number | undefined {
  const spb = 60 / bpm, inBar = beat - Math.floor(beat / bar + HAIR) * bar, since = Math.max(0, inBar - Math.floor(inBar + HAIR)), next = Math.min(1 - since, bar - inBar);
  if (next * spb <= CLICK_EARLY) return t + next * spb;
  return since * spb <= Math.min(CLICK_RINGS, spb / 2) ? t - since * spb : undefined;
}

/** Listens for the beginning of a sound in levels given one after another, some 10 ms apart. */
export class SoundStart {
  private room?: number;
  private lastLoud?: number;
  private recent: { t: number; loud: boolean; click?: number }[] = [];
  private click?: number;
  /** How loud the click heard now has been, and those before it, when nothing else was heard. */
  private peak = 0;
  private clicks: number[] = [];
  /** How much of the song the microphone hears, as it mostly is, and from how many levels that is known. */
  private leak = 0;
  private learnt = 0;

  /** quiet: how long it must have been quiet before a sound counts as a beginning, in seconds. */
  constructor(private readonly quiet = 0.5) {}

  /** The level the song may reach in the microphone; beyond all while that is not known yet. */
  private ofSong(level: number, song: number, clicks: boolean): number {
    if (song < SONG_LEAST) return 0;
    const now = Math.max(1e-6, level / song);
    // Goes up or down by the same step each time, and so settles where half the levels are above: someone who sings now and then does not move it much
    if (!this.learnt) this.leak = now;
    else if (!clicks) this.leak *= now > this.leak ? LEARNT : 1 / LEARNT;
    this.learnt++;
    return this.learnt < KNOWN_SONG ? Infinity : this.leak * song * OVER_SONG;
  }

  /** Takes the level (RMS) at time t. click: the time of the metronome's click that is heard then, if any; song: how loud the app's own sound was around then. Returns when a sound began, once there is one. */
  add(t: number, level: number, { click, song = 0 }: { click?: number; song?: number } = {}): number | undefined {
    const room = this.room ?? (song < SONG_LEAST ? level : 0), least = Math.max(LEAST, room * OVER_ROOM, this.ofSong(level, song, click !== undefined));
    this.lastLoud ??= t;
    const ready = t - this.lastLoud >= this.quiet;
    // Worked out anew for each level, the time of one click differs by a hair
    if (this.click !== undefined && (click === undefined || Math.abs(click - this.click) > CLICK_EARLY)) {
      if (ready) this.clicks = [...this.clicks, this.peak].slice(-CLICKS_KEPT);
      this.peak = 0;
    }
    this.click = click;
    if (click !== undefined) this.peak = Math.max(this.peak, level);
    else if (song < SONG_LEAST) this.room = room + (level - room) * (level < room ? FALL : RISE);
    const loud = level > (click === undefined ? least : this.clicks.length < KNOWN_CLICKS ? Infinity : Math.max(least, Math.max(...this.clicks) * OVER_CLICK));
    this.recent = [...this.recent.filter(x => x.t > t - BACK), { t, loud, click }];
    if (!ready) { if (loud) this.lastLoud = t; return undefined; }
    if (this.recent.filter(x => x.loud && x.t > t - WITHIN).length < LOUD) return undefined;
    // What is heard as soon as a click has rung out began with the click
    const first = this.recent.findIndex(x => x.loud);
    return this.recent[first].click ?? this.recent[first - 1]?.click ?? this.recent[first].t;
  }
}

/** Where the song goes on from as someone begins to play to the metronome alone. */
export interface Joined {
  /** The beat of the song at a time from the beginning of that sound on, so that its bars go on as the metronome counted them. */
  beatAt(t: number): number;
  /** The beat the recording starts on: the bar line, or the sound itself if it came before that. */
  from: number;
}

/** Fits a sound that began at time t, with the metronome at place, into the first bar that starts at the playhead or after it. */
export function joinSong(song: Bars & Tempo, playhead: number, t: number, { beat, bar, bpm }: ClickPlace): Joined {
  const start = barLineFrom(song, playhead), into = beat - Math.floor((beat + RUSHED) / bar) * bar, line = t - into * 60 / bpm;
  const beatAt = (at: number) => (at < line ? start - (line - at) * bpm / 60 : start + beatsIn(song, start, at - line));
  return { beatAt, from: into < 0 ? Math.max(0, start + into) : start };
}
