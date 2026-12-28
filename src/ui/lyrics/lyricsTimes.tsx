// Setting when each line of the lyrics is sung: the song plays, and a tap as a line begins gives it its time. The tapping itself is useLyricTaps.ts.
import { useMemo, useSyncExternalStore } from 'react';
import type { Engine } from '../../audio/Engine';
import { clearPlaces, isSung, shiftLines, withLyrics, type LyricLine } from '../../core/lyrics';
import type { Song } from '../../core/song';
import { barBeat, secondsBetween } from '../../core/songTime';
import { usePressNow } from '../launch/useLaunch';
import type { SongEdits } from '../tracks/songEdits';
import { LineList } from './lineList';
import { useLaunched } from './lyricsShown';
import { useLyricTaps } from './useLyricTaps';

/** How far Earlier and Later move all lines, in seconds. */
const NUDGE = 0.1;

/** A time to a tenth of a second, such as "1:05.3". */
function timeOf(seconds: number) {
  const tenths = Math.round(seconds * 10);
  return `${Math.floor(tenths / 600)}:${String(Math.floor(tenths / 10) % 60).padStart(2, '0')}.${tenths % 10}`;
}

/** The lines with their times, and the buttons. */
export function LyricsTimes({ engine, song, lines, edits }: { engine: Engine; song: Song; lines: readonly LyricLine[]; edits: SongEdits }) {
  const { transport } = engine, playing = useSyncExternalStore(transport.subscribe, () => transport.playing), launched = useLaunched(engine);
  const { at, lost, tap, rest, back, start } = useLyricTaps(engine, song, lines, edits), press = usePressNow(tap), pressRest = usePressNow(rest);
  const done = at >= lines.length, some = lines.some(l => l.beat !== undefined);
  const times = useMemo(() => lines.map(l => (l.beat === undefined ? undefined : { time: timeOf(secondsBetween(song, 0, l.beat)), place: `Bar ${barBeat(l.beat, song)}` })), [lines, song]);
  const nudge = (seconds: number) => edits.change(s => withLyrics(s, shiftLines(s.lyrics ?? [], s, seconds)), `Moved the lyrics ${seconds < 0 ? 'earlier' : 'later'}`);
  const says = launched ? 'Clips launched from the grid play now. Go back to the timeline to set the times.'
    : done ? 'All lines have their turn behind them. Choose a line to set its time again, or press Show to see them follow the song.'
      : playing ? 'Press the large button, or Space, as the marked line begins. Rest (Enter) marks where nobody sings, and Take back (Backspace) undoes the last one.'
        : 'Press Play, or Space, to start the song, and then again as each line begins.';
  return (
    <div className="ly-times">
      <LineList lines={lines} at={done ? null : at} back="Back to the line that waits" tip="Goes on from this line, and plays from a little before it" onPress={start}
        classOf={(l, i) => (i === at ? 'now' : l.beat === undefined ? 'unplaced' : '')} canPress={isSung}
        before={(_, i) => <small className="ly-time" title={times[i]?.place}>{times[i]?.time ?? '–'}</small>} />
      <div className="ly-tap">
        <p role="status">{says}{lost > 0 && ` ${lost} other ${lost === 1 ? 'line' : 'lines'} would be out of order now, and lost ${lost === 1 ? 'its time' : 'their times'}.`}</p>
        <div>
          <button className="ly-big" {...press} disabled={launched || (playing && done)}>{playing ? 'This line begins' : 'Play'}</button>
          <button {...pressRest} disabled={!playing || launched} title="Nobody sings from here on, until the next line (Enter)">Rest</button>
          <button onClick={back} disabled={!some} title="Takes the last time back, and goes back a little in the song (Backspace)">Take back</button>
          <span className="ly-space" />
          <button onClick={() => nudge(-NUDGE)} disabled={!some} title="Moves all lines a tenth of a second earlier, if you press a little late">Earlier</button>
          <button onClick={() => nudge(NUDGE)} disabled={!some} title="Moves all lines a tenth of a second later, if you press a little early">Later</button>
          <button onClick={() => { edits.change(s => withLyrics(s, clearPlaces(s.lyrics ?? [])), 'Cleared the times of the lyrics'); start(0); }} disabled={!some} title="Takes the times of all lines away. The words stay.">Clear the times</button>
        </div>
      </div>
    </div>
  );
}
