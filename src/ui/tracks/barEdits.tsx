// Putting empty bars into the song and taking bars out of it, for all tracks together, from the timeline's menu. The rules are in core/rearrange.ts and core/sections.ts.
import { barAt, barNumberAt } from '../../core/bars';
import { emptyBars, loopBars, overLimit } from '../../core/rearrange';
import { deleteTime, insertTime } from '../../core/sections';
import type { Song } from '../../core/song';
import type { ModMenuItem } from '../moduleMenu';
import { NumberMenu } from './numberMenu';
import type { SongEdits } from './songEdits';

/** The most bars put in at once. */
const MOST_BARS = 999;
/** The number of the bar that starts at a beat, as the ruler shows it. */
export const barNumber = (s: Song, beat: number) => barNumberAt(s, beat);
/** Bars from one beat up to another, in words: "bar 5", "bars 5–8". */
export function barsText(s: Song, from: number, to: number): string {
  const a = barNumber(s, from), b = barNumber(s, to) - 1;
  return a === b ? `bar ${a}` : `bars ${a}–${b}`;
}

/** The menu's entries about bars, for a press on a beat. */
export function barItems(s: Song, beat: number): ModMenuItem[] {
  const looped = loopBars(s);
  return [
    { act: 'insertbars', label: `Insert empty bars before bar ${barNumber(s, barAt(s, beat).start)}…`, sep: true, tip: 'Everything from that bar on moves later, on all tracks: clips, chords, changes of tempo and bar length, and lines.' },
    ...(looped ? [{ act: 'deletebars', label: `Delete ${barsText(s, looped.from, looped.to)}, where the loop is`, tip: 'Takes these bars out of all tracks. What comes after moves up to fill their place.' }] : []),
  ];
}

/** Takes the bars of the loop out of the song. */
export function deleteLoopBars(s: Song, edits: SongEdits) {
  const looped = loopBars(s);
  if (looped) edits.change(x => deleteTime(x, looped.from, looped.to), `Deleted ${barsText(s, looped.from, looped.to)}`);
}

/** Changes the song by moving bars about, as one undo step. If the song cannot be kept that way, it stays as it is and flash says why. */
export function rearrangeSong(song: Song, edits: SongEdits, flash: (text: string) => void, change: (s: Song) => Song, label: string) {
  const problem = overLimit(change(song));
  if (problem) flash(problem);
  else edits.change(change, label);
  return !problem;
}

/** Asks how many empty bars to put in before the bar a beat is in. flash: says why it cannot be done. */
export function InsertBarsMenu({ x, y, beat, song, edits, flash, onClose }: {
  x: number; y: number; beat: number; song: Song; edits: SongEdits; flash(text: string): void; onClose(): void;
}) {
  const at = barAt(song, beat).start, number = barNumber(song, at);
  const insert = (n: number) => {
    const bars = Math.round(n);
    rearrangeSong(song, edits, flash, s => insertTime(s, at, emptyBars(s, at, bars)), `Inserted ${bars === 1 ? 'an empty bar' : `${bars} empty bars`} before bar ${number}`);
  };
  return <NumberMenu x={x} y={y} title={`Before bar ${number}`} unit="empty bars" act="Insert them on all tracks" value={4} min={1} max={MOST_BARS} onNumber={insert} onClose={onClose} />;
}
