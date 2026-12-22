// The toolbar over the rack, for what only concerns the instrument on show: its menus, Pause, the rack's zoom
// and the cables. What concerns both views is in the toolbar at the top of the window (App.tsx).
import type { Engine } from '../audio/Engine';
import { PauseButton } from './pauseButton';
import { CABLE_OPACITY, setSettings, useSettings } from './settings';
import { ZoomControl } from './zoom';

/** The instrument view's toolbar. children: its menus, at the left. */
export function RackBar({ engine, zoom, zoomTo, children }: { engine: Engine; zoom: number; zoomTo(z: number): void; children: React.ReactNode }) {
  const { showCables, cableOpacity } = useSettings();
  return (
    <div className="tools viewbar" role="toolbar" aria-label="Instrument">
      {children}
      <span className="tspacer" />
      <PauseButton engine={engine} />
      <ZoomControl zoom={zoom} zoomTo={zoomTo} />
      <div className="op">
        <button className={'cabtoggle' + (showCables ? ' on' : '')} aria-pressed={showCables} onClick={() => setSettings({ showCables: !showCables })}
          title={!showCables ? 'Show the cables' : 'Hide the cables, to see and reach the panels; the plugs stay, so you still see what is patched'}><i className="swled" />Cables</button>
        <input type="range" aria-label="Cable opacity" title="Cable opacity" min={CABLE_OPACITY.min} max={CABLE_OPACITY.max} step={CABLE_OPACITY.step}
          value={cableOpacity} disabled={!showCables} onChange={e => setSettings({ cableOpacity: +e.target.value })} />
      </div>
    </div>
  );
}
