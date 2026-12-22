// The Toolbars tab of Settings: what is in each toolbar, where the user pins what must always show, and whether it may take several lines.
import { pinKey, TOOLBARS, TOOLBAR_IDS, type ToolbarId, type ToolDef } from '../core/toolbars';
import { PIN } from './pinIcon';
import { useSettings } from './settings';
import { toggleLines, togglePin } from './toolbarChoices';

/** All toolbars, one under the other. */
export function ToolbarSettings() {
  return (
    <>
      <p className="empty tbs-about">Where a toolbar has no room for everything, what is used least moves into its ⋯ menu. Click the controls that should always stay in the toolbar. If you pin more than fits, the toolbar takes more lines.</p>
      {TOOLBAR_IDS.map(id => <ToolbarRow key={id} id={id} />)}
    </>
  );
}

/** One toolbar: its items in their order, group by group, and the switch for several lines. */
function ToolbarRow({ id }: { id: ToolbarId }) {
  const { toolbarPins, toolbarLines } = useSettings(), { label } = TOOLBARS[id], items: readonly ToolDef[] = TOOLBARS[id].items;
  return (
    <fieldset className="set-row">
      <legend>{label}</legend>
      <div className="tbs-items">
        {items.map((x, i) => {
          const on = toolbarPins.includes(pinKey(id, x.id));
          return (
            <button key={x.id} type="button" className={'tbs-pin' + (on ? ' on' : '') + (items[i + 1] && items[i + 1].group !== x.group ? ' last' : '')} aria-pressed={on}
              title={on ? 'Pinned: always in the toolbar' : 'Click to keep it always in the toolbar'} onClick={() => togglePin(id, x.id)}>{PIN}{x.name}</button>
          );
        })}
      </div>
      <label className="tbs-lines"><input type="checkbox" checked={toolbarLines.includes(id)} onChange={() => toggleLines(id)} />Show all, on several lines if need be</label>
    </fieldset>
  );
}
