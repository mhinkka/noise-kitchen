// Places in a song and lengths of it as the status bar under the tracks writes them (ui/statusBar.tsx): in bars and beats, and in seconds. A place
// is counted from 1, as on the ruler, so the song begins at "1.1"; a length counts what fits in it, so a bar is "1.0" and a beat "0.1".
import { barAt, barOfBeat, barsAfter, type Bars } from './bars';
import { secondsBetween, type Tempo } from './songTime';

/** A stretch of the song, in beats from its start. */
export interface Stretch { from: number; to: number }

/** Beats without what is less than a hundredth, which is as finely as they are written. */
const hundredths = (beats: number) => Math.round(beats * 100) / 100;

/** A bar and what is over it, in beats; a part of a beat follows in hundredths, if there is one: "3.2" or "3.2.50". first: what the first beat is called. */
function written(bar: number, over: number, first: 0 | 1): string {
  const all = Math.max(0, Math.round(over * 100)), part = all % 100;
  return `${bar}.${Math.floor(all / 100) + first}${part ? `.${String(part).padStart(2, '0')}` : ''}`;
}

/** A place in the song as bar and beat, counted from 1: "3.2", and halfway through that beat "3.2.50". */
export function exactPlace(beat: number, bars: Bars): string {
  const at = hundredths(Math.max(0, beat)), { index, start } = barAt(bars, at);
  return written(index + 1, at - start, 1);
}

/** The length of a stretch in the bars of the song there, and the beats over: "2.1" is two bars and a beat, "0.0.25" a quarter of a beat. */
export function lengthInBars({ from, to }: Stretch, bars: Bars): string {
  const end = from + hundredths(Math.max(0, to - from)), whole = Math.max(0, Math.floor(barOfBeat(bars, end) - barOfBeat(bars, from) + 1e-4));
  return written(whole, end - barsAfter(bars, from, whole), 0);
}

/** Seconds as written: "12.34 s". */
export const secondsText = (secs: number) => `${secs.toFixed(2)} s`;

/** How long a stretch of the song is, in seconds. */
export const stretchSeconds = (tempo: Tempo, { from, to }: Stretch) => secondsText(secondsBetween(tempo, from, to));

/** The stretch that some things take up, from the start of the first to the end of the last, `at` beats into the song; undefined without any. */
export const stretchOf = (things: readonly { start: number; length: number }[], at = 0): Stretch | undefined =>
  (things.length ? { from: at + Math.min(...things.map(t => t.start)), to: at + Math.max(...things.map(t => t.start + t.length)) } : undefined);
