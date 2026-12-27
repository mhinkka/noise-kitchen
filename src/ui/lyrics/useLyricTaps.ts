// Setting the times of the lyrics by tapping: which line waits for its time, and what a tap, a rest and taking one back do to the song.
// All taps in a row are one undo step, until something else changes the song.
import { useEffect, useRef, useState } from 'react';
import type { Engine } from '../../audio/Engine';
import { nextSung, placeLine, placeRest, takeBack, tidyBeat, withLyrics, type LyricLine } from '../../core/lyrics';
import type { Song } from '../../core/song';
import { beatsBack } from '../../core/songTime';
import { unswung } from '../../core/swing';
import { useLatest } from '../hooks';
import { playSong } from '../playSong';
import type { SongEdits } from '../tracks/songEdits';

/** How far the song goes back after a tap is taken back, and before a line that is chosen, in seconds. */
const LEAD_IN = 4;
/** Keys pressed in these are theirs. */
const TAKEN = 'input,textarea,select,[contenteditable=true],[role=dialog],.modmenu,.pm-over';

/** What can be done while tapping. at: the index of the line that waits, or the number of lines when all are done; lost: how many other lines the last tap took the times of. */
export interface LyricTaps { at: number; lost: number; tap(): void; rest(): void; back(): void; start(index: number): void }

/** Keeps the line that waits, and listens for the keys: Space for a line, Enter for a rest, Backspace to take one back. */
export function useLyricTaps(engine: Engine, song: Song, lines: readonly LyricLine[], edits: SongEdits): LyricTaps {
  const { transport } = engine;
  const [waits, setWaits] = useState(() => {
    const first = lines.findIndex((l, i) => l.beat === undefined && nextSung(lines, i) === i);
    return first < 0 ? nextSung(lines, 0) : first;
  });
  const [lost, setLost] = useState(0), at = nextSung(lines, waits);
  /** The song as the last tap left it: while it is that, the next tap belongs to the same step. */
  const mine = useRef<Song | null>(null);

  const write = (next: readonly LyricLine[], to: number, gone = 0) => {
    if (mine.current !== song) edits.begin('Set the times of the lyrics');
    const after = withLyrics(song, next);
    mine.current = after;
    edits.set(() => after);
    setWaits(to);
    setLost(gone);
  };
  /** The beat heard now, as it is written; undefined while nothing can be placed. */
  const heard = () => (!transport.playing || transport.countdown() || transport.launcher.active ? undefined : tidyBeat(unswung(engine.heardBeat(), song.swing)));
  const goTo = (beat: number) => transport.seek(Math.max(0, beat - beatsBack(song, beat, LEAD_IN)));

  const taps: LyricTaps = {
    at, lost,
    tap() {
      const beat = heard();
      if (!transport.playing) { playSong(engine); return; }
      if (beat === undefined || at >= lines.length) return;
      const placed = placeLine(lines, at, beat);
      write(placed.lines, nextSung(lines, at + 1), placed.lost);
    },
    rest() {
      const beat = heard();
      if (beat === undefined) return;
      const placed = placeRest(lines, at, beat);
      write(placed.lines, placed.at, placed.lost);
    },
    back() {
      const was = takeBack(lines, at);
      if (!was) return;
      write(was.lines, was.at);
      goTo(was.beat);
    },
    start(index) {
      setWaits(index);
      setLost(0);
      // From a little before it, or before what comes before it where it has no time yet
      const beat = lines[index].beat ?? lines.slice(0, index).reduce<number | undefined>((b, l) => l.beat ?? b, undefined);
      goTo(beat ?? 0);
    },
  };

  const latest = useLatest(taps);
  useEffect(() => {
    /** What a key does here, if it is one of these. */
    const actOf = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey || el?.closest?.(TAKEN)) return undefined;
      if (e.code === 'Space') return () => latest.current.tap();
      // On a button these are its own, but not on the lines, which are pressed to go to them
      if (el?.closest?.('button,a')) return undefined;
      return e.key === 'Enter' ? () => latest.current.rest() : e.key === 'Backspace' ? () => latest.current.back() : undefined;
    };
    // Before the button that has the focus and the Space that stops the song; the way up too, at which a button is pressed
    const down = (e: KeyboardEvent) => {
      const act = actOf(e);
      if (!act) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) act();
    };
    const up = (e: KeyboardEvent) => { if (e.code === 'Space' && actOf(e)) { e.preventDefault(); e.stopImmediatePropagation(); } };
    addEventListener('keydown', down, true);
    addEventListener('keyup', up, true);
    return () => { removeEventListener('keydown', down, true); removeEventListener('keyup', up, true); };
  }, [latest]);
  return taps;
}
