// The strip above the bar numbers, where a drag marks the stretch of the song that loops, and that punch-in recording keeps to. The stretch is
// what the piano roll and the recording editor show as chosen too (decision 191). It is selected by a press on it, or as it is drawn: then Delete takes the mark away. A right-click, a finger held on it or Enter opens its menu.
import { useCallback, useRef, useState } from 'react';
import { loopBars } from '../../core/rearrange';
import { loopSong, MIN_LENGTH, placeLoop, removeLoop, toggleLoop, type Song } from '../../core/song';
import { barBeat } from '../../core/songTime';
import { snapDown, snapTo, stepAt, stepEnd } from '../../core/timeline';
import { loopToggled } from '../../core/undoLabels';
import { ModuleMenu } from '../moduleMenu';
import { useSettings } from '../settings';
import { barsText, deleteLoopBars } from './barEdits';
import { pressDrag } from './pressDrag';
import type { StripView } from './rulerMarks';
import type { SongEdits } from './songEdits';

/** The strip. song: as shown, with a drag's change. */
export function LoopStrip({ song, zoom, grid, view, draft, edits }: StripView & { song: Song; edits: SongEdits }) {
  const { loop } = song, { beatAt, scroller, inset } = view, { punchIn } = useSettings();
  const strip = useRef<HTMLDivElement>(null), [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  /** Puts the keyboard on the stretch, once it is drawn, which is what selects it. */
  const select = () => { requestAnimationFrame(() => strip.current?.querySelector<HTMLElement>('.tl-loop')?.focus({ preventScroll: true })); };
  const remove = () => {
    edits.change(removeLoop, 'Removed the loop');
    strip.current?.focus({ preventScroll: true }); // or a second press of Delete would reach the clips or the rack
  };

  /** A press on the loop strip: draws a new loop, or moves or resizes the one there. A click on it switches it on or off. */
  const down = (e: React.PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return;
    const part = (e.target as HTMLElement).dataset.part, beat0 = beatAt(e.clientX);
    pressDrag(e, {
      scroller, inset, sideways: true,
      click: () => { if (part) { edits.change(toggleLoop, loopToggled(song)); select(); } },
      ...(part ? { hold: (x: number, y: number) => setMenu({ x, y }) } : {}),
      move: p => {
        const g = p.altKey ? 0 : grid, by = beatAt(p.clientX) - beat0;
        let a: number, b: number;
        if (!loop || !part) {
          const first = Math.max(0, Math.min(beat0, beat0 + by)), last = Math.max(0, beat0, beat0 + by);
          [a, b] = [snapDown(first, g), stepEnd(last, g)];
        } else if (part === 'start') [a, b] = [Math.min(snapTo(loop.start + by, g), Math.max(0, loop.end - (stepAt(loop.end - 1e-3, g) || MIN_LENGTH))), loop.end];
        else if (part === 'end') [a, b] = [loop.start, Math.max(snapTo(loop.end + by, g), loop.start + (stepAt(loop.start, g) || MIN_LENGTH))];
        else { a = snapTo(loop.start + by, g); b = a + loop.end - loop.start; }
        // A new one is on. One moved stays as it was
        draft.preview(s => (loop && part ? placeLoop : loopSong)(s, a, b));
      },
      drop: () => { draft.commit(!loop || !part ? 'Drew a loop' : part === 'start' || part === 'end' ? 'Resized the loop' : 'Moved the loop'); select(); },
      cancel: () => draft.preview(null),
    });
  };

  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'Delete' || e.key === 'Backspace') { if (loop) remove(); }
    else if (e.key === 'Enter' && loop) { const b = e.currentTarget.getBoundingClientRect(), x = b.left + loop.start * zoom; setMenu({ x: Math.max(x, inset ?? 0) + 20, y: b.bottom }); }
    else return;
    // Not also for the timeline
    e.preventDefault();
    e.stopPropagation();
  };

  // The menu stands beside the strip, not in it, as React hands its presses on to what holds it
  return <>
    <div className="tl-loops" ref={strip} tabIndex={-1} onPointerDown={down} onKeyDown={keys} title="Drag here to choose a part of the song to play over and over">
      {loop && (
        <div className={'tl-loop' + (loop.off ? ' off' : '') + (punchIn ? ' punch' : '')} data-part="all" style={{ left: loop.start * zoom, width: (loop.end - loop.start) * zoom }}
          role="button" tabIndex={0} aria-label={`The loop, from ${barBeat(loop.start, song)} to ${barBeat(loop.end, song)}, ${loop.off ? 'off' : 'on'}`}
          onContextMenu={e => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }}
          title={(punchIn ? 'Only this part is recorded (Punch in, in the menu beside Record). ' : '') + (loop.off ? 'The loop is off. Click to switch it on; drag to move it.' : 'The song loops here. Click to switch it off; drag it or its ends to move it.') + ' Del removes it; right-click for more.'}>
          <i data-part="start" /><i data-part="end" />
        </div>
      )}
    </div>
    {menu && loop && <LoopMenu {...menu} song={song} edits={edits} onRemove={remove} onClose={closeMenu} />}
  </>;
}

/** The menu of the stretch: the loop on or off, the mark gone, or the bars gone that it covers. */
function LoopMenu({ x, y, song, edits, onRemove, onClose }: { x: number; y: number; song: Song; edits: SongEdits; onRemove(): void; onClose(): void }) {
  const bars = loopBars(song), off = song.loop?.off;
  const pick = (act: string) => {
    if (act === 'toggle') edits.change(toggleLoop, loopToggled(song));
    else if (act === 'bars') deleteLoopBars(song, edits);
    else onRemove();
  };
  return (
    <ModuleMenu x={x} y={y} title="Loop" color="var(--accent)" onClose={onClose} onPick={pick}
      items={[
        { act: 'toggle', label: off ? 'Switch the loop on' : 'Switch the loop off' },
        { act: 'remove', label: 'Remove the loop', keys: 'Del', tip: 'Takes away only the mark on this strip. The music stays.' },
        ...(bars ? [{ act: 'bars', label: `Delete ${barsText(song, bars.from, bars.to)}`, sep: true, tip: 'Takes these bars out of all tracks. What comes after moves up to fill their place.' }] : []),
      ]} />
  );
}
