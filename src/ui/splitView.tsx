// The two views, tracks above and the instrument below, with a divider between them to share the space.
// Either can also fill the window alone. Both stay mounted while hidden, so the rack keeps its scroll
// position and KEYS still plays from the computer keyboard.
import { useRef } from 'react';
import { clamp } from '../core/params';
import { useDivider } from './divider';
import { getSettings, setSettings, SPLIT, VIEWS, type View } from './settings';

/** How far one press of an arrow key moves the divider, as a share of the height. */
const KEY_STEP = 0.04;

/** Shows the tracks and the instrument again where the Present view lies in their place. */
export function leavePresent() {
  if (getSettings().present) setSettings({ present: false });
}

/** Shows a view, in place of Present too, remembering the last one that filled the window, which the divider goes back to. */
export function showView(view: View) {
  setSettings({ view, present: false, ...(view === 'split' ? {} : { singleView: view }) });
}

/** How the panes are laid out: as the view chosen says, but a clip opened while only the tracks show lies under them, until it is closed. */
export const layoutOf = (view: View, clipOpen: boolean): View => (view === 'tracks' && clipOpen ? 'split' : view);

/** Where a drag leaves the divider: from share `at`, moved dy pixels in a view `height` pixels tall. */
export const dividerAt = (at: number, dy: number, height: number) =>
  (height > 0 ? clamp(at + dy / height, SPLIT.min, SPLIT.max) : at);

/** The drawing on each view's button: lanes for the tracks, knobs for the instrument. */
const ICONS: Record<View, React.ReactNode> = {
  tracks: <path d="M3 4.5h12M3 9h8M3 13.5h10" />,
  split: <><path d="M3 3.5h12M3 7h8M1.5 10.2h15" /><circle cx="5.5" cy="14" r="1.6" /><circle cx="12.5" cy="14" r="1.6" /></>,
  instrument: <><circle cx="5.5" cy="5.5" r="2.4" /><circle cx="12.5" cy="5.5" r="2.4" /><path d="M3 13.5h12" /></>,
};

/** The toolbar's buttons that choose the view. view: the one that shows, or null for none of them; onView: shows the one chosen. */
export function ViewSwitch({ view, onView }: { view: View | null; onView(view: View): void }) {
  return (
    <span className="tgroup viewsw" role="group" aria-label="View">
      {VIEWS.map(v => (
        <button key={v.id} className={v.id === view ? 'on' : ''} aria-pressed={v.id === view} onClick={() => onView(v.id)} aria-label={v.label} title={v.tip}>
          <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">{ICONS[v.id]}</svg>
        </button>
      ))}
    </span>
  );
}

/** The tracks and instrument panes. view: how they are laid out (layoutOf); at: the tracks' share of the height when both show; onView: shows one of them alone; cover: what shows in place of both, if anything. */
export function SplitView({ view, at, onView, tracks, instrument, cover }: { view: View; at: number; onView(view: View): void; tracks: React.ReactNode; instrument: React.ReactNode; cover?: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const { now, bar } = useDivider({
    axis: 'y', value: at, ...SPLIT, step: KEY_STEP, place: (from, px) => dividerAt(from, px, box.current?.clientHeight ?? 0), onSet: splitAt => setSettings({ splitAt }),
    label: 'Divider between the tracks and the instrument', told: 100,
    tip: 'Drag to share the space between the tracks and the instrument, or use the arrow keys. Double-click to go back to one view.',
  });
  const single = () => { const s = getSettings(); onView(s.view === 'split' ? s.singleView : s.view); };

  const rows = cover ? '0 0 0 minmax(0,1fr)' : view === 'split' ? `minmax(0,${now * 100}fr) auto minmax(0,${(1 - now) * 100}fr)`
    : view === 'tracks' ? 'minmax(0,1fr) 0 0' : '0 0 minmax(0,1fr)';
  return (
    <div className="split" ref={box} style={{ gridTemplateRows: rows }}>
      <div className={'split-pane' + (cover || view === 'instrument' ? ' split-hid' : '')}>{tracks}</div>
      {view === 'split' && !cover ? (
        <div {...bar}
          onKeyDown={e => { if (e.key === 'Enter') { single(); e.preventDefault(); } else bar.onKeyDown(e); }} onDoubleClick={single} />
      ) : <div />}
      <div className={'split-pane' + (cover || view === 'tracks' ? ' split-hid' : '')}>{instrument}</div>
      {cover}
    </div>
  );
}
