// The choice of how the song swings, in the toolbar of the Tracks view.
import type { Song } from '../../core/song';
import { SWINGS, type Swing } from '../../core/swing';
import type { SongEdits } from './songEdits';

const keyOf = (s?: Swing) => (s ? `${s.unit}/${s.share.toFixed(3)}` : '');
const ALL = SWINGS.flatMap(g => g.choices);

/** Lets the user choose the song's swing. One that is not on the list, from a file, is shown as it is. */
export function SwingSelect({ song, edits }: { song: Song; edits: SongEdits }) {
  const now = keyOf(song.swing), listed = !now || ALL.some(c => keyOf(c.swing) === now);
  const choose = (key: string) => edits.change(({ swing: _old, ...s }) => {
    const swing = ALL.find(c => keyOf(c.swing) === key)?.swing;
    return swing ? { ...s, swing } : s;
  }, key ? `Set the swing to ${ALL.find(c => keyOf(c.swing) === key)?.label ?? key}` : 'Turned the swing off');
  return (
    <label className="tl-snap" title="Swing: plays every second short note a little late, for a shuffling feel. The notes stay where you wrote them, and sequencers that follow the song swing too. Triplets stay as they are.">Swing
      <select value={now} onChange={e => choose(e.target.value)}>
        <option value="">Off</option>
        {!listed && <option value={now}>{Math.round(song.swing!.share * 100)}%</option>}
        {SWINGS.map(g => (
          <optgroup key={g.label} label={g.label}>
            {g.choices.map(c => <option key={c.label} value={keyOf(c.swing)}>{c.label}</option>)}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
