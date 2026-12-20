// The two views, tracks above and the instrument below, with a divider between them to share the space.
// Either can also fill the window alone. Both stay mounted while hidden, so the rack keeps its scroll
// position and KEYS still plays from the computer keyboard.
import { useRef, useState } from 'react';
import { clamp } from '../core/params';
import { getSettings, setSettings, SPLIT, VIEWS, type View } from './settings';

/** How far one press of an arrow key moves the divider, as a share of the height. */
const KEY_STEP = 0.04;

/** Shows a view, remembering the last one that filled the window, which the divider goes back to. */
export function showView(view: View) {
  setSettings(view === 'split' ? { view } : { view, singleView: view });
}

/** Where a drag leaves the divider: from share `at`, moved dy pixels in a view `height` pixels tall. */
export const dividerAt = (at: number, dy: number, height: number) =>
  (height > 0 ? clamp(at + dy / height, SPLIT.min, SPLIT.max) : at);

/** The drawing on each view's button: lanes for the tracks, knobs for the instrument. */
const ICONS: Record<View, React.ReactNode> = {
  tracks: <path d="M3 4.5h12M3 9h8M3 13.5h10" />,
  split: <><path d="M3 3.5h12M3 7h8M1.5 10.2h15" /><circle cx="5.5" cy="14" r="1.6" /><circle cx="12.5" cy="14" r="1.6" /></>,
  instrument: <><circle cx="5.5" cy="5.5" r="2.4" /><circle cx="12.5" cy="5.5" r="2.4" /><path d="M3 13.5h12" /></>,
};

/** The toolbar's buttons that choose the view. */
export function ViewSwitch({ view }: { view: View }) {
  return (
    <span className="tgroup viewsw" role="group" aria-label="View">
      {VIEWS.map(v => (
        <button key={v.id} className={v.id === view ? 'on' : ''} aria-pressed={v.id === view} onClick={() => showView(v.id)} aria-label={v.label} title={v.tip}>
          <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">{ICONS[v.id]}</svg>
        </button>
      ))}
    </span>
  );
}

/** The tracks and instrument panes. at: the tracks' share of the height when both show. */
export function SplitView({ view, at, tracks, instrument }: { view: View; at: number; tracks: React.ReactNode; instrument: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  /** Where the divider is during a drag; it is kept in the settings when the drag ends. */
  const [dragAt, setDragAt] = useState<number | null>(null);
  const drag = useRef<{ y: number; at: number } | null>(null);
  const now = dragAt ?? at;

  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { y: e.clientY, at };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d && (dragAt !== null || e.clientY !== d.y)) setDragAt(dividerAt(d.at, e.clientY - d.y, box.current?.clientHeight ?? 0));
  };
  const end = () => {
    drag.current = null;
    if (dragAt !== null) setSettings({ splitAt: dragAt });
    setDragAt(null);
  };
  const key = (e: React.KeyboardEvent) => {
    const to = { ArrowUp: at - KEY_STEP, ArrowDown: at + KEY_STEP, Home: SPLIT.min, End: SPLIT.max }[e.key];
    if (e.key === 'Enter') showView(getSettings().singleView);
    else if (to !== undefined) setSettings({ splitAt: clamp(to, SPLIT.min, SPLIT.max) });
    else return;
    e.preventDefault();
  };

  const rows = view === 'split' ? `minmax(0,${now * 100}fr) auto minmax(0,${(1 - now) * 100}fr)`
    : view === 'tracks' ? 'minmax(0,1fr) 0 0' : '0 0 minmax(0,1fr)';
  return (
    <div className="split" ref={box} style={{ gridTemplateRows: rows }}>
      <div className={'split-pane' + (view === 'instrument' ? ' split-hid' : '')}>{tracks}</div>
      {view === 'split' ? (
        <div className={'split-bar' + (dragAt !== null ? ' on' : '')} role="separator" aria-orientation="horizontal" tabIndex={0}
          aria-label="Divider between the tracks and the instrument" aria-valuemin={SPLIT.min * 100} aria-valuemax={SPLIT.max * 100} aria-valuenow={Math.round(now * 100)}
          onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onKeyDown={key}
          onDoubleClick={() => showView(getSettings().singleView)}
          data-tip="Drag to share the space between the tracks and the instrument, or use the arrow keys. Double-click to go back to one view." data-tip-title="Divider" />
      ) : <div />}
      <div className={'split-pane' + (view === 'tracks' ? ' split-hid' : '')}>{instrument}</div>
    </div>
  );
}
