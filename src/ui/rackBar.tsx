// The toolbar over the rack, for what only concerns the instrument on show: its menus, Pause, the rack's zoom
// and the cables. What concerns both views is in the toolbar at the top of the window (App.tsx).
import type { Engine } from '../audio/Engine';
import { PauseButton } from './pauseButton';
import { SelectButton, useTouchThere } from './selectMore';
import { CABLE_OPACITY, setSettings, useSettings } from './settings';
import { Toolbar } from './toolbar';
import { ZoomControl } from './zoom';

/** Whether cables show, and how opaque they are. */
function CablesControl() {
  const { showCables, cableOpacity } = useSettings();
  return (
    <div className="op">
      <button className={'cabtoggle' + (showCables ? ' on' : '')} aria-pressed={showCables} onClick={() => setSettings({ showCables: !showCables })}
        title={!showCables ? 'Show the cables' : 'Hide the cables, to see and reach the panels; the plugs stay, so you still see what is patched'}><i className="swled" />Cables</button>
      <input type="range" aria-label="Cable opacity" title="Cable opacity" min={CABLE_OPACITY.min} max={CABLE_OPACITY.max} step={CABLE_OPACITY.step}
        value={cableOpacity} disabled={!showCables} onChange={e => setSettings({ cableOpacity: +e.target.value })} />
    </div>
  );
}

/** The instrument view's toolbar. menu: the Instrument menu, at the left. */
export function RackBar({ engine, zoom, zoomTo, menu }: { engine: Engine; zoom: number; zoomTo(z: number): void; menu: React.ReactNode }) {
  const touch = useTouchThere();
  return (
    <Toolbar id="rack" className="viewbar" nodes={{
      menu: menu,
      pause: <PauseButton engine={engine} />,
      select: touch && <SelectButton what="modules" />,
      zoom: <ZoomControl zoom={zoom} zoomTo={zoomTo} />,
      cables: <CablesControl />,
    }} />
  );
}
