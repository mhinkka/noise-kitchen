// The toolbar over the rack, for what only concerns the instrument on show: its menu, the switches, volume and pan of its track, the rack's zoom
// and the cables. What concerns both views is in the toolbar at the top of the window (App.tsx).
import type { Engine } from '../audio/Engine';
import type { Track } from '../core/song';
import { CABLE_OPACITY, setSettings, useSettings } from './settings';
import { Toolbar } from './toolbar';
import { ZoomControl } from './zoom';
import type { SongEdits } from './tracks/songEdits';
import { TrackPan, TrackVolume, type MixLineActions } from './tracks/trackMix';
import { TrackSwitches } from './tracks/trackSwitches';

/** The track whose instrument shows, with what its controls need (see TrackSwitches and TrackVolume). */
interface TrackShown { track: Track; engine: Engine; armed: boolean; off: boolean; lines: MixLineActions; edits: SongEdits; onArm(id: string): void }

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

/** The instrument view's toolbar. of: the track whose instrument it is, for the same switches and sliders as in the track's head; menu: the Instrument menu, at the left. */
export function RackBar({ of, zoom, zoomTo, menu }: { of: TrackShown; zoom: number; zoomTo(z: number): void; menu: React.ReactNode }) {
  return (
    <Toolbar id="rack" guide="instrument" className="viewbar" nodes={{
      menu: menu,
      switches: <TrackSwitches {...of} />,
      mix: <div className="tb-mix"><TrackVolume {...of} /><TrackPan {...of} /></div>,
      zoom: <ZoomControl zoom={zoom} zoomTo={zoomTo} />,
      cables: <CablesControl />,
    }} />
  );
}
