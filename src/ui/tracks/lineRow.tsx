// One row under a track: the line that a knob of its instrument follows along the song, with its points. At the left are a button that folds
// the row to a thin strip, the knob's name, its value at the playhead and a menu.
import { useEffect, useRef } from 'react';
import type { Transport } from '../../audio/transport';
import { lineAt } from '../../core/automation';
import { unswung } from '../../core/swing';
import { useRaf } from '../hooks';
import { DrawnLine, textOf, useLineStrip, type LineStripOf } from './lineStrip';
import { HEIGHT } from './useLinePoints';

/** The height of a folded row's strip, which shows the line small, and the room it leaves above and below it, in pixels. */
const FOLDED = 20, FOLDED_ROOM = 3;

/**
 * The row. beats: how many the timeline shows; look: a request to bring it into view, by a new object.
 * folded: shown as a thin strip, whose points cannot be reached; onFold folds it or opens it, and with all, every line of the track.
 */
export function LineRow({ beats, transport, look, folded, onFold, onShow, ...of }: LineStripOf & {
  beats: number; transport: Transport; look: object | null; folded: boolean; onFold(on: boolean, all?: boolean): void; onShow(trackId: string): void;
}) {
  const { trackId, line: { pd, points, name }, song, zoom } = of;
  const row = useRef<HTMLDivElement>(null), value = useRef<HTMLSpanElement>(null), shown = useRef('');
  const strip = useLineStrip({ ...of, more: trackId ? [
    { act: 'foldall', label: 'Fold every line of the track', sep: true },
    { act: 'openall', label: 'Open every line of the track' },
  ] : [], onMore: act => onFold(act === 'foldall', true) });

  useRaf(() => {
    const text = textOf(pd, lineAt(points, pd, unswung(transport.position(), song.swing)));
    if (text !== shown.current && value.current) value.current.textContent = shown.current = text;
  }, true);

  useEffect(() => {
    if (!look) return;
    row.current?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    row.current?.animate?.([{ filter: 'brightness(1.9)' }, { filter: 'none' }], 900);
  }, [look]);

  return (
    <div className={'ln-row' + (folded ? ' folded' : '')} ref={row}>
      <div className="trk-head ln-head" onContextMenu={e => { e.preventDefault(); strip.openMenu(e.clientX, e.clientY); }}>
        <button className="ln-fold" aria-expanded={!folded} aria-label={`${folded ? 'Open' : 'Fold'} the line of ${name}`} onClick={() => onFold(!folded)}
          title={folded ? 'Open the line, to see and move its points' : 'Fold the line to a thin strip, to make room'}>{folded ? '▸' : '▾'}</button>
        <span className="ln-name" title={`${name} follows this line while the song plays`}>{name}</span>
        <span className="ln-value" ref={value} title="The value of the line at the playhead" />
        <button className="trk-more" aria-haspopup="menu" aria-label={`Menu of the line of ${name}`} title="Copy, clear or remove this line"
          onClick={e => { const r = e.currentTarget.getBoundingClientRect(); strip.openMenu(r.left, r.bottom + 2); }}>⋯</button>
      </div>
      {folded ? (
        <div className="tl-lane ln-area ln-strip" style={{ minHeight: FOLDED }} onClick={() => onFold(false)} title="Click to open the line">
          <DrawnLine points={points} pd={pd} zoom={zoom} width={beats * zoom} height={FOLDED} room={FOLDED_ROOM} />
        </div>
      ) : (
        <div className="tl-lane ln-area" style={{ minHeight: HEIGHT }} {...strip.area(() => onShow(trackId))}>
          <DrawnLine points={points} pd={pd} zoom={zoom} width={beats * zoom} />
          {strip.inside}
        </div>
      )}
      {strip.menu}
    </div>
  );
}
