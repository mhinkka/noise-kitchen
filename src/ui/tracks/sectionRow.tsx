// The sections of the song, in a row at the top of the ruler: a press on a bar without one opens a box that names a section there, a press on
// a section opens its menu. Dragging a section moves it with all that is in it, or copies it with Ctrl; dragging its edge moves only the edge.
// The rules are in core/sections.ts.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Engine } from '../../audio/Engine';
import { cableColorName, textOn } from '../../core/cableOps';
import { colorOfName, colorSection, copySection, deleteSection, dropPlace, freeName, moveSection, moveSectionEnd, placeAfterMove, placedSections, removeSection, renameSection, SECTION_NAMES, sectionAt, sectionColor, startSection, type PlacedSection } from '../../core/sections';
import { loopSong, MAX_SECTION_NAME, MAX_SECTIONS, type Song } from '../../core/song';
import { barBeat } from '../../core/songTime';
import { barAt } from '../../core/bars';
import { quoted } from '../../core/undoLabels';
import { ModuleMenu } from '../moduleMenu';
import { playSong } from '../playSong';
import { useSettings } from '../settings';
import { Swatches } from '../swatches';
import { barNumber, barsText, InsertBarsMenu, rearrangeSong } from './barEdits';
import { pressDrag } from './pressDrag';
import { Strip, type StripView } from './rulerMarks';
import type { SongEdits } from './songEdits';

/** A place on the screen, and the beat it is about. */
interface At { x: number; y: number; beat: number }
/** What the naming box is for: a new section at a beat, or the one with an index. */
type Naming = At & { rename?: number };

/** A change of the song's bars, and what it is called in the undo history. at: where the section it is about then stands. */
interface Rearranging { change(s: Song): Song; label: string; at: number }

/** Where a section comes to stand when it goes before the one with the index `to`, in words. */
function placeText(sections: readonly PlacedSection[], to: number): string {
  const next = sections[to];
  return next ? `before ${quoted(next.name)}` : `after ${quoted(sections[sections.length - 1].name)}`;
}
const moving = (all: readonly PlacedSection[], x: PlacedSection, to: number): Rearranging =>
  ({ change: s => moveSection(s, x.index, to), label: `Moved ${quoted(x.name)} ${placeText(all, to)}`, at: placeAfterMove(x.index, to) });
const copying = (all: readonly PlacedSection[], x: PlacedSection, to: number): Rearranging =>
  ({ change: s => copySection(s, x.index, to), label: `Copied ${quoted(x.name)} ${placeText(all, to)}`, at: to });
/** One place earlier (-1) or later (1), or undefined at the end of the row. */
function nudging(all: readonly PlacedSection[], x: PlacedSection, by: -1 | 1): Rearranging | undefined {
  const at = x.index + by;
  return all[at] && moving(all, x, by < 0 ? at : at + 1);
}
const duplicating = (all: readonly PlacedSection[], x: PlacedSection): Rearranging => ({ ...copying(all, x, x.index + 1), label: `Duplicated ${quoted(x.name)}` });
const deleting = (s: Song, x: PlacedSection): Rearranging => ({ change: y => deleteSection(y, x.index), label: `Deleted ${quoted(x.name)}, ${barsText(s, x.start, x.end)}`, at: x.index });

/** The row. song: the song as it is; view.draft holds it with a drag's change; flash: says why something cannot be done. */
export function SectionRow({ song, engine, edits, view, draft, zoom, flash }: Omit<StripView, 'grid'> & { song: Song; engine: Engine; edits: SongEdits; flash(text: string): void }) {
  const [menu, setMenu] = useState<At | null>(null), [naming, setNaming] = useState<Naming | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []), closeNaming = useCallback(() => setNaming(null), []);
  const [inserting, setInserting] = useState<At | null>(null);
  const closeInserting = useCallback(() => setInserting(null), []);
  /** Which of the sections shown is being dragged. */
  const [lifted, setLifted] = useState<number | null>(null);
  const { shown } = draft, sections = placedSections(shown), palette = useSettings().sectionPalette;
  const look = (x: PlacedSection) => { const color = sectionColor(x, palette); return { left: x.start * zoom, width: x.length * zoom, color: textOn(color), '--sec': color } as React.CSSProperties; };

  /** A press on a beat: the menu of the section there, or the box that starts one. */
  const openAt = (x: number, y: number, on: number) => {
    const it = sectionAt(song, on), beat = barAt(song, on).start;
    // Edges are off the bar lines once the length of a bar was changed: stay in the section pressed
    if (it) setMenu({ x, y, beat: Math.max(beat, it.start) }); else setNaming({ x, y, beat });
  };
  const remove = (x: PlacedSection) => edits.change(s => removeSection(s, x.index), `Removed the name ${quoted(x.name)}`);
  const resized = (x: PlacedSection) => `Changed where ${quoted(x.name)} ends`;

  const rearrange = (r: Rearranging | undefined) => { if (r) rearrangeSong(song, edits, flash, r.change, r.label); };

  const sectionDown = (e: React.PointerEvent, x: PlacedSection) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.stopPropagation();
    const on = view.beatAt(e.clientX);
    let now: Rearranging | undefined, place = '';
    const end = () => { setLifted(null); draft.preview(null); };
    pressDrag(e, {
      scroller: view.scroller, inset: view.inset, sideways: true,
      start: () => setLifted(x.index),
      move: p => {
        // The pointer is over the song as it was, so that what moves aside does not change where it lands
        const to = dropPlace(song, view.beatAt(p.clientX)), copy = p.ctrlKey || p.metaKey, went = `${to} ${copy}`;
        if (went === place) return;
        place = went;
        now = copy ? copying(sections, x, to) : placeAfterMove(x.index, to) === x.index ? undefined : moving(sections, x, to);
        setLifted(now?.at ?? x.index);
        draft.preview(now?.change ?? null);
      },
      drop: () => { end(); rearrange(now); },
      cancel: end,
      click: p => openAt(p.clientX, p.clientY, on),
      hold: (x0, y0) => openAt(x0, y0, on),
    });
  };
  const edgeDown = (e: React.PointerEvent, x: PlacedSection) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.stopPropagation();
    const from = view.beatAt(e.clientX);
    pressDrag(e, {
      scroller: view.scroller, inset: view.inset, sideways: true,
      move: p => { const to = x.end + view.beatAt(p.clientX) - from; draft.preview(s => moveSectionEnd(s, x.index, to)); },
      drop: () => draft.commit(resized(x)),
      cancel: () => draft.preview(null),
    });
  };
  const edgeKey = (e: React.KeyboardEvent, x: PlacedSection) => {
    const to = e.key === 'ArrowLeft' ? barAt(song, x.end - 1e-3).start : e.key === 'ArrowRight' ? barAt(song, x.end).end : undefined;
    if (to === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    edits.change(s => moveSectionEnd(s, x.index, to), resized(x));
  };
  const key = (e: React.KeyboardEvent, x: PlacedSection) => {
    const { left, bottom } = e.currentTarget.getBoundingClientRect();
    const ctrl = e.ctrlKey || e.metaKey, by = { ArrowLeft: -1, ArrowRight: 1 }[e.key] as -1 | 1 | undefined;
    if (e.key === 'Enter') openAt(Math.max(left, 0) + 20, bottom, x.start);
    else if ((e.altKey && by) || (ctrl && e.key.toLowerCase() === 'd')) {
      const r = by ? nudging(sections, x, by) : duplicating(sections, x), row = e.currentTarget.parentElement;
      rearrange(r);
      // The keyboard stays with the section, or goes to its copy
      if (r) requestAnimationFrame(() => row?.querySelectorAll<HTMLElement>('.tl-section')[r.at]?.focus());
    }
    else if (e.key === 'Delete' || e.key === 'Backspace') remove(x);
    else return;
    // Not also for the row or the timeline
    e.preventDefault();
    e.stopPropagation();
  };

  // The menus stand beside the row, not in it, as React hands their presses on to what holds them
  return <>
    <Strip className="tl-sections" label="Sections" view={view} position={() => engine.transport.position()} onOpen={openAt}
      title="Click a bar to start a section there, such as a verse or a chorus.">
      {sections.map(x => (
        <button key={x.index} className={'tl-section' + (x.index === lifted ? ' lifted' : '')} style={look(x)}
          aria-label={`${x.name}, ${barsText(shown, x.start, x.end)}`} title={`${x.name}, ${barsText(shown, x.start, x.end)}. Click for its menu. Drag it to move it with all that is in it, on all tracks; hold Ctrl to copy it.`}
          onPointerDown={e => sectionDown(e, x)} onKeyDown={e => key(e, x)}><span>{x.name}</span></button>
      ))}
      {sections.map(x => (
        <button key={x.index} className="tl-sectionend" style={{ left: x.end * zoom }} aria-label={`End of ${x.name}, ${barBeat(x.end, shown)}`} title={`Drag to move the end of ${x.name}. The music stays where it is.`}
          onPointerDown={e => edgeDown(e, x)} onKeyDown={e => edgeKey(e, x)} />
      ))}
      {!sections.length && <p>Click a bar to start a section there</p>}
    </Strip>
    {menu && <SectionMenu {...menu} song={song} engine={engine} edits={edits} onRemove={remove} onRearrange={rearrange} onName={rename => setNaming({ ...menu, rename })} onInsert={at => setInserting({ ...menu, beat: at })} onClose={closeMenu} />}
    {inserting && <InsertBarsMenu {...inserting} song={song} edits={edits} flash={flash} onClose={closeInserting} />}
    {naming && <NameBox {...naming} song={song} edits={edits} onClose={closeNaming} />}
  </>;
}

/** The menu of the section at a beat. onName: asks for its name, or, without an index, for that of a new section at the beat; onInsert: asks how many bars to put in at a beat. */
function SectionMenu({ x, y, beat, song, engine, edits, onRemove, onRearrange, onName, onInsert, onClose }: At & {
  song: Song; engine: Engine; edits: SongEdits; onRemove(x: PlacedSection): void; onRearrange(r?: Rearranging): void; onName(index?: number): void; onInsert(beat: number): void; onClose(): void;
}) {
  const it = sectionAt(song, beat), palette = useSettings().sectionPalette;
  if (!it) return null;
  const all = placedSections(song), earlier = nudging(all, it, -1), later = nudging(all, it, 1);
  const pick = (act: string) => {
    if (act === 'play') playSong(engine, it.start);
    else if (act === 'loop') edits.change(s => loopSong(s, it.start, it.end), `Looped ${quoted(it.name)}`);
    else if (act === 'rename') onName(it.index);
    else if (act === 'plaincolor') edits.change(s => colorSection(s, it.index), `Took the colour of ${quoted(it.name)} from its name`);
    else if (act === 'start') onName();
    else if (act === 'dup') onRearrange(duplicating(all, it));
    else if (act === 'earlier') onRearrange(earlier);
    else if (act === 'later') onRearrange(later);
    else if (act === 'insert') onInsert(it.start);
    else if (act === 'delete') onRearrange(deleting(song, it));
    else onRemove(it);
  };
  return (
    <ModuleMenu x={x} y={y} title={`${it.name}, ${barsText(song, it.start, it.end)}`} color={sectionColor(it, palette)} onClose={onClose} onPick={pick}
      items={[
        { act: 'play', label: 'Play from here' },
        { act: 'loop', label: 'Loop this section' },
        { act: 'rename', label: 'Rename…', sep: true },
        ...(it.color ? [{ act: 'plaincolor', label: 'Colour by its name', tip: 'Takes away its own colour, so that it looks like others of its name again.' }] : []),
        ...(beat > it.start ? [{ act: 'start', label: `Start another section at bar ${barNumber(song, beat)}…`, disabled: (song.sections?.length ?? 0) >= MAX_SECTIONS }] : []),
        { act: 'dup', label: 'Duplicate', keys: 'Ctrl+D', sep: true, tip: 'Puts a copy of it, with all that is in it, right after it.' },
        { act: 'earlier', label: 'Move earlier', keys: 'Alt+←', disabled: !earlier },
        { act: 'later', label: 'Move later', keys: 'Alt+→', disabled: !later },
        { act: 'insert', label: 'Insert empty bars before it…' },
        { act: 'remove', label: 'Remove the name only', keys: 'Del', sep: true, tip: 'The section before it goes on over its bars. The music stays.' },
        { act: 'delete', label: 'Delete the section and its bars', tip: 'Takes its bars out of all tracks. What comes after moves up.' },
      ]}>
      <Swatches label="Section colour" palette={palette} current={sectionColor(it, palette)}
        onPick={c => { onClose(); edits.change(s => colorSection(s, it.index, c), `Coloured ${quoted(it.name)} ${cableColorName(c).toLowerCase()}`); }} />
    </ModuleMenu>
  );
}

/** Asks for a section's name: one of the usual ones by a click, or any other typed. A name that is taken gets a number. */
function NameBox({ x, y, beat, rename, song, edits, onClose }: Naming & { song: Song; edits: SongEdits; onClose(): void }) {
  const field = useRef<HTMLInputElement>(null), old = rename === undefined ? undefined : song.sections?.[rename]?.name;
  const palette = useSettings().sectionPalette;
  useEffect(() => {
    // For another name of one that has one: after the menu, which gives the keyboard to its first entry
    if (rename === undefined) return undefined;
    const t = requestAnimationFrame(() => { field.current?.focus(); field.current?.select(); });
    return () => cancelAnimationFrame(t);
  }, [rename]);
  const take = (given: string) => {
    const name = given.trim();
    if (!name) return;
    onClose();
    const free = freeName(song, name, rename);
    if (rename === undefined) edits.change(s => startSection(s, beat, free), `Started ${quoted(free)} at bar ${barNumber(song, beat)}`);
    else if (free !== old) edits.change(s => renameSection(s, rename, free), `Renamed ${quoted(old ?? '')} to ${quoted(free)}`);
  };
  return (
    <ModuleMenu x={x} y={y} title={old === undefined ? `A section from bar ${barNumber(song, beat)} on` : `Rename ${old}`} items={[]} onPick={() => {}} onClose={onClose}>
      <div className="tl-chordpick tl-sectionpick">
        {SECTION_NAMES.map(n => <button key={n} style={{ '--sec': colorOfName(n, palette) } as React.CSSProperties} onClick={() => take(n)}>{n}</button>)}
      </div>
      <label className="tl-numberfield tl-sectionname">
        <input ref={field} defaultValue={old} placeholder="Another name" aria-label="Name of the section" maxLength={MAX_SECTION_NAME} spellCheck={false} autoComplete="off"
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); take(e.currentTarget.value); } }} />
        then Enter
      </label>
    </ModuleMenu>
  );
}
