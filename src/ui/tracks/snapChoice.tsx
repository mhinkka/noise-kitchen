// The choice of what things snap to, shared by the timeline and the recording editor: one setting, so that both go by the same grid.
import { SNAPS, type Snap } from '../../core/timeline';
import { setSettings, useSettings } from '../settings';

/** The choice. title: what snaps there. */
export function SnapChoice({ title }: { title: string }) {
  const { timelineSnap } = useSettings();
  return (
    <label className="tl-snap" title={title}>Snap
      <select value={timelineSnap} onChange={e => setSettings({ timelineSnap: e.target.value as Snap })}>
        {SNAPS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>
    </label>
  );
}
