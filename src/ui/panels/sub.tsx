// The panel of SUB (modules/sub.ts).
import { subLayout } from '../../core/subpatch';
import { usePanel } from '../context';
import { Grow, Ins, J, K, Knobs, Outs } from '../controls';
import { useTurnedInside } from '../turnedKnobs';

/** The chosen knobs, then the inputs, then the outputs on a dark plate. */
export default function SubPanel() {
  const { mod, a, spec: { def } } = usePanel();
  const cols = mod.sub ? subLayout(mod.sub).cols : 3;
  const turned = useTurnedInside(a.engineId(mod.id)), count = mod.sub?.patch.modules.length ?? 0;
  return <>
    <button className="sub-open" data-turned={turned} onClick={() => a.openSub(mod.id)} data-tip-title={`Open ${def.name}`}
      data-tip="Shows the modules inside in the rack, to change them there. Double-clicking the name does the same; Esc or the bar at the top comes back out.">
      {count} module{count === 1 ? '' : 's'} inside <span aria-hidden="true">▸</span>
    </button>
    {def.params.length > 0
      ? <Knobs cols={cols}>{def.params.map(p => <K key={p.id} p={p.id} size="sm" />)}</Knobs>
      : <p className="sub-hint">No knobs shown. Edit in its menu picks them.</p>}
    <Grow />
    {def.inputs.length > 0 && <Ins cols={cols}>{def.inputs.map(p => <J key={p.id} p={p.id} />)}</Ins>}
    {def.outputs.length > 0 && <Outs cols={cols}>{def.outputs.map(p => <J key={p.id} p={p.id} out />)}</Outs>}
  </>;
}
