// The takes of the clip open in the piano roll or the drum editor: the button that tells which one plays and opens the menu of them, and their rows under the
// notes, as under a track (../tracks/takeRows.tsx). Picking parts of takes makes several clips of one, so the rows show all that hang together with the open one.
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { Harmony } from '../../core/chordFollow';
import type { Clip, Song, Track } from '../../core/song';
import { notesStarting, type PlacedNote } from '../../core/songPlayback';
import { takeCount, takeNow } from '../../core/takeChoices';
import { runOf, type InRow } from '../../core/takeRows';
import { RoundsMenu } from '../tracks/roundsMenu';
import type { SongEdits } from '../tracks/songEdits';
import { TakeRows, useOpenTakes } from '../tracks/takeRows';
import { useTellCursor, type CursorAt } from '../tracks/timelineCursor';
import type { RollView } from './useNotes';

/** What shows of the takes. from, to: the beats of the clip that all they are in reaches over; beside: what plays there beside the clip. */
export interface RollTakesShown { open: boolean; track: Track; from: number; to: number; beside: readonly PlacedNote[]; /** Whether there is something to choose from. */ some: boolean; shows(r: InRow): boolean; toggle(): void }

const NOTHING: readonly Clip[] = [];
/** Room for the scrollbar that the notes have beside them and the rows do not, in pixels, or the rows could not follow to the end. */
const SCROLLBAR = 40;

/** The rows for the open clip. song: as it is; track: as it is shown, with a drag's change; alone: a clip of the grid, which has nothing beside it. */
export function useRollTakes({ song, edits, track, clip, alone, harmony }: { song: Song; edits: SongEdits; track: Track; clip: Clip; alone: boolean; harmony?: Harmony }): RollTakesShown {
  const shown = useOpenTakes(song, edits, 'editor');
  const run = useMemo(() => { const all = alone ? NOTHING : runOf(track, clip.id); return all.some(c => takeCount(c) > 1) ? all : NOTHING; }, [track, clip.id, alone]);
  const some = run.length > 0, open = some && shown.has(track.id), toggle = () => shown.toggle(track.id);
  const shows = useCallback((r: InRow) => run.includes(r.clip), [run]);
  const beside = useMemo(() => {
    const others = open ? run.filter(c => c.id !== clip.id) : NOTHING;
    return others.length ? notesStarting(others, Math.min(...others.map(c => c.start)), Math.max(...others.map(c => c.start + c.length)), harmony) : [];
  }, [open, run, clip.id, harmony]);
  const from = open ? Math.min(...run.map(c => c.start)) - clip.start : 0, to = open ? Math.max(...run.map(c => c.start + c.length)) - clip.start : 0;
  return { open, track, from, to, beside, some, shows, toggle };
}

/** The button in the toolbar, with the menu that the number on a clip opens. */
export function RollTakesButton({ song, clip, edits, rows }: { song: Song; clip: Clip; edits: SongEdits; rows: RollTakesShown }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null), count = takeCount(clip);
  return <>
    <button aria-haspopup="menu" aria-expanded={!!at} onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setAt({ x: r.left, y: r.bottom + 4 }); }}
      title="Takes: other notes for the same clip, of which one plays. Add one to try a variation, choose which plays, or show them under each other to pick and combine parts.">{count > 1 ? `Take ${takeNow(clip) + 1}/${count}` : 'Takes'} ▾</button>
    {at && <RoundsMenu {...at} clipId={clip.id} song={song} selected={[clip.id]} edits={edits} rows={rows.some ? rows : undefined} onClose={() => setAt(null)} />}
  </>;
}

/** The rows under the notes, which go sideways with them. at: the beat where the clip starts; x0: where the song starts, in pixels; width: of all that scrolls;
 * placeAt: the place in the song at a screen x, for the line at the mouse, as over the notes. */
export function RollTakes({ scroller, view, at, x0, width, placeAt, rows }: {
  scroller: RefObject<HTMLDivElement>; view: RollView; at: number; x0: number; width: number; placeAt(x: number, free: boolean): CursorAt; rows: Omit<React.ComponentProps<typeof TakeRows>, 'view' | 'x0' | 'apart'>;
}) {
  const box = useRef<HTMLDivElement>(null);
  // Space plays from the line over the notes only: here it would take the keys away from the part that is selected
  const cursor = useTellCursor((x, free) => ({ ...placeAt(x, free), play: undefined }));
  useEffect(() => {
    const s = scroller.current, b = box.current;
    if (!s || !b) return;
    const follow = () => { b.scrollLeft = s.scrollLeft; }, off = () => Math.abs(b.scrollLeft - s.scrollLeft) > 1;
    // Scrolled itself, by a finger or a wheel, it takes the notes along, as far as those go
    const lead = () => { if (off()) s.scrollLeft = b.scrollLeft; if (off()) follow(); };
    follow();
    s.addEventListener('scroll', follow);
    b.addEventListener('scroll', lead);
    return () => { s.removeEventListener('scroll', follow); b.removeEventListener('scroll', lead); };
  }, [scroller, width]);
  return (
    <div className="roll-takes" ref={box} onScroll={cursor.scrolled}>
      <div {...cursor.body} style={{ width: width + SCROLLBAR }}>
        <TakeRows {...rows} apart x0={x0} view={{ beatAt: x => at + view.beatAt(x), rowAt: () => 0, get scroller() { return view.scroller; }, inset: view.inset, focus: () => scroller.current?.focus({ preventScroll: true }) }} />
      </div>
    </div>
  );
}
