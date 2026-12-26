// Changing the wavetable of a WAVE in its editor: the frames, the one chosen, and the undo steps. A table of the app becomes a copy with the
// first change, which the song keeps from then on.
import { useMemo, useState } from 'react';
import { clamp } from '../../core/params';
import type { Frame } from '../../core/waveFrame';
import { withFrame } from '../../core/waveEdits';
import { tableNow } from '../../audio/loadedTables';
import { builtinTable, framesOf, framesOfTable, isDrawn, isLoaded, type DrawnWave, type Wave } from '../../core/wavetable';
import { usePanel } from '../context';

/** Any wavetable as one that can be drawn on. One from a file is ready when the editor opens. */
function drawnOf(w: Wave | undefined): DrawnWave {
  if (isDrawn(w)) return w;
  const t = isLoaded(w) && tableNow(w);
  return { frames: t && t !== 'missing' ? framesOfTable(t) : framesOf(builtinTable(w)) };
}

/** What the parts of the editor work on. at: the frame chosen, from 0. */
export interface WaveEdit {
  wave: DrawnWave; frames: readonly Frame[]; at: number; frame: Frame;
  /** Whether it still shows a table of the app or of a file that nothing has changed. */
  untouched: boolean;
  choose(at: number): void;
  /** Starts an undo step that the changes without a label belong to. */
  begin(label: string): void;
  /** Changes the frame chosen. */
  setFrame(f: Frame, label?: string): void;
  /** Changes the row of frames, and chooses one of them. */
  setFrames(frames: readonly Frame[], at: number, label?: string): void;
  setRaw(raw: boolean): void;
  /** Takes back what was changed since the editor opened, a step at a time; undefined where there is nothing to. */
  undo?(): void;
  redo?(): void;
}

/** What the editor of the panel's WAVE needs, from when it opens. */
export function useWaveEdit(first: number): WaveEdit {
  const { mod, a } = usePanel(), was = mod.wave;
  const wave = useMemo(() => drawnOf(was), [was]);
  const [opened] = useState(was), [undone, setUndone] = useState(0);
  const [chosen, choose] = useState(() => Math.round(first * (wave.frames.length - 1))), at = clamp(chosen, 0, wave.frames.length - 1);
  const put = (next: DrawnWave, label?: string) => { setUndone(0); a.setWave(mod.id, next, label); };
  const setFrames = (frames: readonly Frame[], to: number, label?: string) => { put({ ...wave, frames }, label); choose(to); };
  return {
    wave, frames: wave.frames, at, frame: wave.frames[at], untouched: !isDrawn(was), choose, setFrames,
    begin: label => { setUndone(0); a.begin(label); },
    setFrame: (f, label) => put({ ...wave, frames: withFrame(wave.frames, at, f) }, label),
    setRaw: raw => put({ frames: wave.frames, ...(raw ? { raw } : {}) }, raw ? 'Kept the frames as loud as they are drawn' : 'Made the frames evenly loud'),
    undo: was === opened ? undefined : () => { a.undo(); setUndone(n => n + 1); },
    redo: undone ? () => { a.redo(); setUndone(n => n - 1); } : undefined,
  };
}
