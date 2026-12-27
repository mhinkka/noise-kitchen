// The lyrics while the song plays: the line sung now large and bright in the middle, those before it dim, and in a rest a bar that
// fills until someone sings again, with the seconds left.
import { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Engine } from '../../audio/Engine';
import { isSung, lyricsAt, placedLines, restAt, restDone, type LyricLine, type LyricMoment } from '../../core/lyrics';
import type { Song } from '../../core/song';
import { swung } from '../../core/swing';
import { useRaf } from '../hooks';
import { useSettings } from '../settings';
import { LineList } from './lineList';

/** Whether clips launched from the grid play, so that the song is at no place of its timeline. */
export const useLaunched = ({ transport: { launcher } }: Engine) => useSyncExternalStore(launcher.subscribe, () => launcher.active);

/** Before anybody sings. */
const NOBODY: LyricMoment = { line: null, wait: null, lit: null };

/** What is sung now, read at every frame and told only when it changes. bar: for what fills along a rest, written straight into the page. */
function useMoment(engine: Engine, song: Song, lines: readonly LyricLine[], off: boolean): { now: LyricMoment; bar: React.RefObject<HTMLElement> } {
  const bar = useRef<HTMLElement>(null);
  const [now, setNow] = useState<LyricMoment>(NOBODY), placed = useMemo(() => placedLines(lines, song.swing), [lines, song.swing]);
  useRaf(() => {
    const { transport } = engine, { loop } = transport, beat = engine.heardBeat(), until = loop && beat < loop.end ? loop.end : undefined;
    const next = off ? NOBODY : lyricsAt(placed, song, beat, until), rest = bar.current && restAt(placed, song, beat, until);
    if (rest) bar.current!.style.transform = `scaleX(${restDone(song, rest, beat).toFixed(4)})`;
    if (next.line !== now.line || next.wait !== now.wait || next.lit !== now.lit) setNow(next);
  }, true);
  return { now, bar };
}

/** The lines. onTimes: goes to where their times are set. */
export function LyricsShown({ engine, song, lines, onTimes }: { engine: Engine; song: Song; lines: readonly LyricLine[]; onTimes(): void }) {
  const launched = useLaunched(engine), { now: { line, wait, lit }, bar } = useMoment(engine, song, lines, launched), { lyricSize } = useSettings();
  const some = lines.some(l => l.beat !== undefined), missing = lines.filter(l => isSung(l) && l.beat === undefined).length;
  return (
    <div className="ly-shown" style={{ '--ly': lyricSize } as React.CSSProperties}>
      {launched ? <p className="ly-note" role="status">Lyrics follow the timeline, and clips launched from the grid play now. Go back to the timeline to see where you are.</p>
        : missing > 0 && <p className="ly-note">{some ? `${missing} ${missing === 1 ? 'line is' : 'lines are'} not placed yet, and shown dimmed.` : 'These words have no times yet, so they cannot follow the song.'} <button onClick={onTimes}>Set the times</button></p>}
      <LineList lines={lines} at={line} lit={lit} back="Back to the line sung now" tip="Plays from here"
        classOf={(l, i) => (l.beat === undefined ? 'unplaced' : i === line ? 'now' : line !== null && i < line ? 'past' : '')}
        canPress={l => l.beat !== undefined} rest={wait !== null && <span className="ly-rest" aria-hidden="true"><span className="ly-restbar"><i ref={bar} /></span><b>{wait}</b></span>} onPress={i => engine.transport.seek(swung(lines[i].beat!, song.swing))} />
    </div>
  );
}
