// The takes of a track under each other, below its clips: a row for each, in which what plays is lit. A drag along a row picks that take for
// the stretch dragged over, a click for the whole piece, and the button at the left wherever the track has it. The song may play meanwhile.
// What was dragged over is then selected, to copy, cut or delete it in that take only (useTakePart.tsx); with Shift or Select it is only selected.
// They are under a track on the timeline, and in the recording editor and the piano roll. The rules are in core/takePicking.ts and core/takeRows.ts. See decisions 104, 224 and 225.
import { memo, useMemo, useRef } from 'react';
import { trackName, type Clip, type Song, type Track } from '../../core/song';
import type { Bars } from '../../core/bars';
import { barBeat, type Tempo } from '../../core/songTime';
import type { Harmony } from '../../core/chordFollow';
import { harmonyOf } from '../../core/songPlayback';
import { isPart, takeCount, takeNow, withChoice } from '../../core/takeChoices';
import { pickRow, withoutRow } from '../../core/takeParts';
import { takeRowsOf, takesShown, withTakesShown, type InRow, type TakesPlace } from '../../core/takeRows';
import { snapDown, snapTo, stepEnd, type Grid } from '../../core/timeline';
import { BinIcon } from '../deleteButton';
import { addsToSelection } from '../selectMore';
import { ClipNotes, useNoteSound } from './clipNotes';
import { ClipWave } from './clipWave';
import { PartBorders } from './partBorders';
import { pressDrag } from './pressDrag';
import type { Draft, SongEdits } from './songEdits';
import type { TimelineView } from './useClips';
import { partSelected, useTellSelected } from './selectedStretch';
import { CursorLine, type CursorAt } from './timelineCursor';
import { useTakePart } from './useTakePart';

/** The tracks whose takes show. */
export interface OpenTakes { has(trackId: string): boolean; toggle(trackId: string): void }

/** Which tracks show their takes at a place. Showing and hiding them are undo steps, as the changes made in the rows are. */
export function useOpenTakes({ tracks }: Pick<Song, 'tracks'>, edits: SongEdits, place: TakesPlace): OpenTakes {
  return useMemo(() => {
    const trackOf = (id: string) => tracks.find(t => t.id === id), has = (id: string) => { const t = trackOf(id); return !!t && takesShown(t, place); };
    return { has, toggle: id => {
      const t = trackOf(id), on = !has(id);
      if (t) edits.change(s => withTakesShown(s, id, place, on), `${on ? 'Showed' : 'Hid'} the takes of “${trackName(t)}”`);
    } };
  }, [tracks, edits, place]);
}

/** The most takes that a clip of a track has to choose from; below 2 there is nothing to show. */
export const mostTakes = (t: Track) => t.clips.reduce((n, c) => Math.max(n, takeCount(c)), 0);

/** What take k of a clip is called: its number, and whether only a part of a round was recorded. */
export const takeText = ({ audio }: Clip, k: number) => `Take ${k + 1}${audio && isPart(audio, k) ? ' (a part)' : ''}`;

/** Take k of one clip, drawn as the clip would play it. */
const Piece = memo(function Piece({ clip, k, zoom, tempo, harmony, sound }: { clip: Clip; k: number; zoom: number; tempo: Tempo; harmony?: Harmony; sound: ReturnType<typeof useNoteSound> }) {
  const c = useMemo(() => withChoice(clip, k), [clip, k]);
  return c.audio ? <ClipWave clip={c} take={c.audio} zoom={zoom} tempo={tempo} /> : <ClipNotes clip={c} harmony={c.follow && harmony} sound={sound} zoom={zoom} tempo={tempo} />;
});

/** The rows. track: as it is shown, with a drag's change; song: as it is without; grid: what a drag snaps to, in beats, unless Alt is held; apart: in an editor, where there are no track headers beside them;
 * shows: which pieces, and so which rows, if not all; x0: where the song starts, in pixels; onOpen: shows a clip large, after a double-click;
 * lineAt: where the line at the mouse is among the rows, in pixels, in a view whose own line does not reach over them. */
export function TakeRows({ track, song, zoom, grid, bars, view, draft, edits, apart, shows, x0 = 0, lineAt, flash, onOpen, onClose }: {
  shows?(r: InRow): boolean; x0?: number; lineAt?(at: CursorAt): number | null; onOpen?(clipId: string): void; track: Track; song: Song; zoom: number; grid: Grid; bars: Bars; view: TimelineView; draft: Draft; edits: SongEdits; apart?: boolean; flash(text: string): void; onClose(): void;
}) {
  const rows = useMemo(() => takeRowsOf(track), [track]), name = trackName(track), group = useRef<HTMLDivElement>(null);
  const sound = useNoteSound(track.instrument), harmony = useMemo(() => harmonyOf(song, track), [song, track]);
  /** The number of the take in a row: those of recordings and of notes are counted apart. */
  const numberOf = (row: number) => row + 1 - rows.findIndex(r => r[0].clip.kind === rows[row]?.[0].clip.kind), called = (row: number) => `take ${numberOf(row)}`;
  const chosen = useTakePart({ song, trackId: track.id, name, called, draft, edits, flash }), { part } = chosen, top = rows.findIndex(r => !shows || r.some(shows));
  useTellSelected(partSelected, part);
  const pick = (row: number, at: { from: number; to: number }) => edits.change(s => pickRow(s, track.id, row, at), `Picked ${called(row)} on “${name}”`);
  /** Deletes the take of a row, in the pieces that show. The part selected goes with it, as the rows are others then. */
  const remove = (row: number) => {
    const ids = rows[row].filter(r => !shows || shows(r)).map(r => r.clip.id);
    edits.change(s => { const left = withoutRow(s, track.id, row, r => ids.includes(r.clip.id)); return part ? chosen.selecting(left, null) : left; }, `Deleted ${called(row)} on “${name}”`);
    focus();
  };
  const whole = (c: Clip) => ({ from: c.start, to: c.start + c.length });
  /** What a row has at a beat. */
  const at = (row: number, beat: number) => rows[row]?.find(({ clip: c }) => beat >= c.start && beat < c.start + c.length);
  // The keys are for the part from then on
  const focus = () => requestAnimationFrame(() => group.current?.focus({ preventScroll: true }));
  const openMenu = (x: number, y: number, row: number, beat: number) => {
    const pressed = at(row, beat);
    if (!part || part.row !== row || beat < part.from || beat > part.to) chosen.choose(pressed ? { row, ...whole(pressed.clip) } : null);
    chosen.openMenu(x, y, { row, beat: Math.max(0, snapTo(beat, grid)) });
  };
  const down = (e: React.PointerEvent, row: number) => {
    if (e.button !== 0 || !e.isPrimary) return;
    const first = view.beatAt(e.clientX), pressed = at(row, first), only = addsToSelection(e);
    let picks = false;
    pressDrag(e, {
      scroller: view.scroller, inset: view.inset, sideways: true,
      hold: (x, y) => openMenu(x, y, row, first),
      move: p => {
        // Every step of the grid that was touched, whole
        const now = view.beatAt(p.clientX), step = p.altKey ? 0 : grid, a = Math.max(0, Math.min(first, now)), b = Math.max(0, first, now);
        const range = { from: snapDown(a, step), to: stepEnd(b, step) };
        picks = !only && pickRow(song, track.id, row, range) !== song;
        draft.preview(s => chosen.selecting(picks ? pickRow(s, track.id, row, range) : s, { row, ...range }));
      },
      drop: () => { draft.commit(picks ? `Picked ${called(row)} for a part of “${name}”` : `Selected a part of ${called(row)} on “${name}”`); focus(); },
      cancel: () => draft.preview(null),
      click: () => {
        const to = pressed ? { row, ...whole(pressed.clip) } : null;
        // Picked and selected in one step
        if (to && !only && takeNow(pressed!.clip) !== pressed!.k) edits.change(s => chosen.selecting(pickRow(s, track.id, row, to), to), `Picked ${called(row)} on “${name}”`);
        else chosen.choose(to);
        focus();
      },
    });
  };
  const fold = <button className="ln-fold" aria-expanded="true" aria-label={`Hide the takes of ${name}`} title="Hide the takes. What you picked stays." onClick={onClose}>▾</button>;
  return (
    <div className={'tk-rows' + (apart ? ' apart' : '')} ref={group} tabIndex={-1} role="group" aria-label={`Takes of ${name}`} onKeyDown={chosen.onKeyDown} onPointerLeave={() => chosen.point(null)}>
      {rows.map((having, row) => {
        if (shows && !having.some(shows)) return null;
        const all = having.every(({ clip, k }) => takeNow(clip) === k);
        const label = (
          <>
            <span className="ln-name"><span className="tk-word">Take </span>{numberOf(row)}</span>
            <button className={'tk-all' + (all ? ' on' : '')} aria-pressed={all} aria-label={`Play ${called(row)} everywhere`} onPointerDown={e => e.stopPropagation()} onClick={() => pick(row, { from: 0, to: Infinity })}
              data-tip={all ? 'This take plays wherever there is one.' : 'Plays this take from beginning to end. Then drag along the other takes to use parts of them.'}>All</button>
            <button className="tk-del" aria-label={`Delete ${called(row)} of ${name}`} onPointerDown={e => e.stopPropagation()} onClick={() => remove(row)}
              data-tip-title={`Delete take ${numberOf(row)}`} data-tip="Deletes this whole take. The other takes stay, and one of them plays where this one did. Where there is no other, nothing is left. Undo brings it back."><BinIcon /></button>
          </>
        );
        return (
          <div className="ln-row tk-row" key={row}>
            {!apart && <div className="trk-head ln-head">{row === top ? fold : <span className="tk-gap" />}{label}</div>}
            <div className="tl-lane tk-lane" onPointerDown={e => down(e, row)} onPointerMove={e => chosen.point(e.pointerType === 'mouse' ? row : null)}
              onContextMenu={e => { e.preventDefault(); e.stopPropagation(); openMenu(e.clientX, e.clientY, row, view.beatAt(e.clientX)); }}>
              {(shows ? having.filter(shows) : having).map(({ clip: c, k }) => {
                const on = takeNow(c) === k;
                return (
                  <div key={c.id} className={'tk-piece' + (on ? ' on' : '')} role="button" tabIndex={0} aria-pressed={on} style={{ left: x0 + c.start * zoom, width: c.length * zoom }} onDoubleClick={onOpen && (() => onOpen(c.id))}
                    aria-label={`Take ${numberOf(row)}${c.audio && isPart(c.audio, k) ? ' (a part)' : ''} at ${barBeat(c.start, bars)}, ${+c.length.toFixed(2)} beats`} onFocus={e => { const to = { row, ...whole(c) }; if (e.currentTarget.matches(':focus-visible') && chosen.selecting(song, to) !== song) edits.set(s => chosen.selecting(s, to)); /* no step for each press of Tab */ }}
                    onKeyDown={e => {
                      if (e.key !== 'Enter' && e.key !== ' ') return;
                      e.preventDefault();
                      e.stopPropagation(); // else the song would start to play
                      if (!on) pick(row, whole(c));
                    }}>
                    <Piece clip={c} k={k} zoom={zoom} tempo={song} harmony={harmony} sound={sound} />
                  </div>
                );
              })}
              {part?.row === row && (
                <div className="tk-part" style={{ left: x0 + part.from * zoom, width: (part.to - part.from) * zoom }}>
                  <PartBorders part={part} view={view} grid={grid} bars={bars} onPreview={to => draft.preview(to && (s => chosen.selecting(s, { row, ...to })))} onChange={to => chosen.choose({ row, ...to }, `Changed the part selected of ${called(row)}`)} onMenu={(x, y, beat) => chosen.openMenu(x, y, { row, beat })} onDrop={focus} />
                </div>
              )}
              {apart && <span className="tk-name">{row === top && fold}{label}</span>}
            </div>
          </div>
        );
      })}
      {lineAt && <CursorLine className="roll-head roll-cursor" xOf={lineAt} />}
      {chosen.menu}
    </div>
  );
}
