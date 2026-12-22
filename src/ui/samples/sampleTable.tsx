// The middle of the samples window: the samples shown, one a row, sorted by a press on a heading. A press chooses one; with Ctrl, Shift or the
// boxes, several.
import { useEffect, useRef } from 'react';
import { sampleShelves } from '../../core/categories';
import type { PickWay, SampleOrder, SampleRow } from '../../core/sampleList';
import { shortLength, sizeText } from './sampleFacts';
import { DRAG_KIND } from './sampleShelves';

const COLUMNS: { by: SampleOrder; name: string }[] = [{ by: 'name', name: 'Name' }, { by: 'secs', name: 'Length' }, { by: 'size', name: 'Size' }, { by: 'added', name: 'Added' }, { by: 'uses', name: 'Uses' }];
const dayText = (t?: number) => (t === undefined ? '' : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: '2-digit' }));
const wayOf = (e: React.MouseEvent, plain: PickWay): PickWay => (e.shiftKey ? 'range' : e.ctrlKey || e.metaKey ? 'toggle' : plain);

/** The table. rows: as they are to be shown; onSort: a heading was pressed; onPick: a sample was; shownFirst: one to scroll to when it opens. */
export function SampleTable({ rows, chosen, by, down, uses, shownFirst, empty, onSort, onPick }: {
  rows: readonly SampleRow[]; chosen: ReadonlySet<string>; by: SampleOrder; down: boolean; uses(id: string): number; shownFirst?: string; empty: string;
  onSort(by: SampleOrder): void; onPick(id: string, way: PickWay): void;
}) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { if (shownFirst) list.current?.querySelector(`[data-sample="${CSS.escape(shownFirst)}"]`)?.scrollIntoView({ block: 'center' }); }, [shownFirst]);
  return (
    <div className="smw-table" role="table" aria-label="Samples" ref={list}>
      <div className="smw-row smw-heads" role="row">
        <span />
        {COLUMNS.map(c => (
          <span key={c.by} role="columnheader" aria-sort={by === c.by ? (down ? 'descending' : 'ascending') : 'none'}>
            <button onClick={() => onSort(c.by)}>{c.name}{by === c.by ? (down ? ' ▾' : ' ▴') : ''}</button>
          </span>
        ))}
      </div>
      {rows.map(s => (
        <div key={s.id} className={'smw-row' + (chosen.has(s.id) ? ' on' : '')} role="row" aria-selected={chosen.has(s.id)} data-sample={s.id} draggable={!s.builtin}
          onClick={e => onPick(s.id, wayOf(e, 'only'))}
          onDragStart={e => {
            e.dataTransfer.setData(DRAG_KIND, chosen.has(s.id) ? [...chosen].join(' ') : s.id);
            e.dataTransfer.effectAllowed = 'move';
          }}>
          <span role="cell"><input type="checkbox" checked={chosen.has(s.id)} aria-label={`Choose ${s.name}`} onClick={e => { e.stopPropagation(); onPick(s.id, wayOf(e, 'toggle')); }} onChange={() => {}} /></span>
          <span role="cell" className="smw-name"><i style={{ background: sampleShelves.color(s) }} /><button>{s.name}</button></span>
          <span role="cell">{shortLength(s.secs)}</span>
          <span role="cell">{s.size === undefined ? '' : sizeText(s.size)}</span>
          <span role="cell">{dayText(s.added)}</span>
          <span role="cell">{uses(s.id) || ''}</span>
        </div>
      ))}
      {!rows.length && <p className="empty">{empty}</p>}
    </div>
  );
}
