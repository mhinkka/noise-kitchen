// A slider that changes the song's mix: a track's volume and pan, and the master volume.
import { useRef } from 'react';
import type { Song } from '../core/song';
import type { SongEdits } from './tracks/songEdits';

/**
 * The slider. short: the text beside it; label: its full name; onValue: the song with the new value. reset: what a
 * double-click sets it to, if anything. All the moves of one drag, or one visit with the keyboard, make one undo step.
 */
export function MixSlider({ label, short, title = label, value, min, max, text, reset, edits, onValue }: {
  label: string; short: string; title?: string; value: number; min: number; max: number; text?: string; reset?: number;
  edits: SongEdits; onValue(s: Song, v: number): Song;
}) {
  const fresh = useRef(true);
  const again = () => { fresh.current = true; };
  return (
    <label className="trk-slide" title={title}><span>{short}</span>
      <input type="range" aria-label={label} aria-valuetext={text} min={min} max={max} step={0.01} value={value} onPointerDown={again} onFocus={again}
        onDoubleClick={reset === undefined ? undefined : () => edits.change(s => onValue(s, reset))}
        onChange={e => {
          const v = +e.target.value;
          if (fresh.current) { edits.begin(); fresh.current = false; }
          edits.set(s => onValue(s, v));
        }} />
    </label>
  );
}
