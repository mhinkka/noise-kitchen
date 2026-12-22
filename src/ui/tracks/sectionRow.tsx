// The sections of the song, in a row at the top of the ruler: a press on a bar without one opens a box that names a section there, a press on
// a section opens its menu, and its edge can be dragged. The rules are in core/sections.ts.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Engine } from '../../audio/Engine';
import { freeName, moveSectionEnd, placedSections, removeSection, renameSection, SECTION_NAMES, sectionAt, sectionColor, startSection, type PlacedSection } from '../../core/sections';
import { loopSong, MAX_SECTION_NAME, MAX_SECTIONS, type Song } from '../../core/song';
import { barBeat } from '../../core/songTime';
import { snapDown } from '../../core/timeline';
import { quoted } from '../../core/undoLabels';
import { ModuleMenu } from '../moduleMenu';
import { playSong } from '../playSong';
import { barNumber, barsText } from './barEdits';
import { pressDrag } from './pressDrag';
import { Strip, type StripView } from './rulerMarks';
import type { SongEdits } from './songEdits';

/** A place on the screen, and the beat it is about. */
interface At { x: number; y: number; beat: number }
/** What the naming box is for: a new section at a beat, or the one with an index. */
type Naming = At & { rename?: number };

/** The row. song: the song as it is; view.draft holds it with a drag's change. */
export function SectionRow({ song, engine, edits, view, draft, zoom }: Omit<StripView, 'grid'> & { song: Song; engine: Engine; edits: SongEdits }) {
  const [menu, setMenu] = useState<At | null>(null), [naming, setNaming] = useState<Naming | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []), closeNaming = useCallback(() => setNaming(null), []);
  const { shown } = draft, sections = placedSections(shown), bar = song.beatsPerBar;

  /** A press on a beat: the menu of the section there, or the box that starts one. */
  const openAt = (x: number, y: number, on: number) => {
    const it = sectionAt(song, on), beat = snapDown(on, bar);
    // Edges are off the bar lines once the length of a bar was changed: stay in the section pressed
    if (it) setMenu({ x, y, beat: Math.max(beat, it.start) }); else setNaming({ x, y, beat });
  };
  const remove = (x: PlacedSection) => edits.change(s => removeSection(s, x.index), `Removed the name ${quoted(x.name)}`);
  const resized = (x: PlacedSection) => `Changed where ${quoted(x.name)} ends`;

  const edgeDown = (e: React.PointerEvent, x: PlacedSection) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.stopPropagation();
    const from = view.beatAt(e.clientX);
    pressDrag(e, {
      scroller: view.scroller, inset: view.inset,
      move: p => { const to = x.end + view.beatAt(p.clientX) - from; draft.preview(s => moveSectionEnd(s, x.index, to)); },
      drop: () => draft.commit(resized(x)),
      cancel: () => draft.preview(null),
    });
  };
  const edgeKey = (e: React.KeyboardEvent, x: PlacedSection) => {
    const by = { ArrowLeft: -bar, ArrowRight: bar }[e.key];
    if (!by) return;
    e.preventDefault();
    e.stopPropagation();
    edits.change(s => moveSectionEnd(s, x.index, x.end + by), resized(x));
  };
  const key = (e: React.KeyboardEvent, x: PlacedSection) => {
    const { left, bottom } = e.currentTarget.getBoundingClientRect();
    if (e.key === 'Enter') openAt(Math.max(left, 0) + 20, bottom, x.start);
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
        <button key={x.index} className="tl-section" style={{ left: x.start * zoom, width: x.length * zoom, '--sec': sectionColor(x.name) } as React.CSSProperties}
          aria-label={`${x.name}, ${barsText(shown, x.start, x.end)}`} title={`${x.name}, ${barsText(shown, x.start, x.end)}. Click for its menu; drag its end to make it longer or shorter. The music stays where it is.`}
          onKeyDown={e => key(e, x)}><span>{x.name}</span></button>
      ))}
      {sections.map(x => (
        <button key={x.index} className="tl-sectionend" style={{ left: x.end * zoom }} aria-label={`End of ${x.name}, ${barBeat(x.end, bar)}`} title={`Drag to move the end of ${x.name}. The music stays where it is.`}
          onPointerDown={e => edgeDown(e, x)} onKeyDown={e => edgeKey(e, x)} />
      ))}
      {!sections.length && <p>Click a bar to start a section there</p>}
    </Strip>
    {menu && <SectionMenu {...menu} song={song} engine={engine} edits={edits} onRemove={remove} onName={rename => setNaming({ ...menu, rename })} onClose={closeMenu} />}
    {naming && <NameBox {...naming} song={song} edits={edits} onClose={closeNaming} />}
  </>;
}

/** The menu of the section at a beat. onName: asks for its name, or, without an index, for that of a new section at the beat. */
function SectionMenu({ x, y, beat, song, engine, edits, onRemove, onName, onClose }: At & {
  song: Song; engine: Engine; edits: SongEdits; onRemove(x: PlacedSection): void; onName(index?: number): void; onClose(): void;
}) {
  const it = sectionAt(song, beat);
  if (!it) return null;
  const pick = (act: string) => {
    if (act === 'play') playSong(engine, it.start);
    else if (act === 'loop') edits.change(s => loopSong(s, it.start, it.end), `Looped ${quoted(it.name)}`);
    else if (act === 'rename') onName(it.index);
    else if (act === 'start') onName();
    else onRemove(it);
  };
  return (
    <ModuleMenu x={x} y={y} title={`${it.name}, ${barsText(song, it.start, it.end)}`} color={sectionColor(it.name)} onClose={onClose} onPick={pick}
      items={[
        { act: 'play', label: 'Play from here' },
        { act: 'loop', label: 'Loop this section' },
        { act: 'rename', label: 'Rename…', sep: true },
        ...(beat > it.start ? [{ act: 'start', label: `Start another section at bar ${barNumber(song, beat)}…`, disabled: (song.sections?.length ?? 0) >= MAX_SECTIONS }] : []),
        { act: 'remove', label: 'Remove the name', keys: 'Del', sep: true, tip: 'The section before it goes on over its bars. The music stays.' },
      ]} />
  );
}

/** Asks for a section's name: one of the usual ones by a click, or any other typed. A name that is taken gets a number. */
function NameBox({ x, y, beat, rename, song, edits, onClose }: Naming & { song: Song; edits: SongEdits; onClose(): void }) {
  const field = useRef<HTMLInputElement>(null), old = rename === undefined ? undefined : song.sections?.[rename]?.name;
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
        {SECTION_NAMES.map(n => <button key={n} style={{ '--sec': sectionColor(n) } as React.CSSProperties} onClick={() => take(n)}>{n}</button>)}
      </div>
      <label className="tl-numberfield tl-sectionname">
        <input ref={field} defaultValue={old} placeholder="Another name" aria-label="Name of the section" maxLength={MAX_SECTION_NAME} spellCheck={false} autoComplete="off"
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); take(e.currentTarget.value); } }} />
        then Enter
      </label>
    </ModuleMenu>
  );
}
