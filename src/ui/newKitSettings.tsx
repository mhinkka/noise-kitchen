// What new drum kits start with, in Settings: which drums have a row in the drum editor, and which pads play them. The list is that of the drum editor.
import { withLayout } from '../core/drumLayout';
import { RollRows } from '../core/rollRows';
import { DrumChoices, type ChangeLayout } from './roll/drumChoices';
import { setSettings, useSettings } from './settings';
import { usePads } from './usePads';

/** The rows of a kit where nothing was chosen. */
const USUAL = RollRows.drums([]).pitches;

/** Says what new kits start with, and folds out the list to change it. */
export function NewKitSettings() {
  const { newDrums } = useSettings(), now = usePads(newDrums), rows = newDrums?.shown;
  // An instrument with nothing but the layout stands for the kits to come
  const change: ChangeLayout = fn => setSettings({ newDrums: fn(withLayout({ modules: [], cables: [] }, newDrums ?? {})).drums });
  const said = [rows ? `${rows.length} ${rows.length === 1 ? 'drum' : 'drums'} shown` : 'the usual drums shown', newDrums?.pads ? 'pads of your choice' : 'pads that play what they send'];
  return (
    <fieldset className="set-row">
      <legend>New drum kits</legend>
      <p className="empty">Every drum kit you add starts with {said.join(', and ')}, unless it has a choice of its own. Kits you have already stay as they are.</p>
      <details className="newkits">
        <summary>Choose drums and pads</summary>
        <div className={'drumpick' + (now.shown ? ' has-pads' : '')}><DrumChoices layout={newDrums} rows={rows ?? USUAL} now={now} change={change} /></div>
      </details>
      {newDrums && <button onClick={() => setSettings({ newDrums: undefined })}>Start them as usual</button>}
    </fieldset>
  );
}
