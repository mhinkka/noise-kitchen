// SUB: a sub-patch, several modules wrapped into one. Its knobs and jacks are the ones chosen for it, so
// its definition comes from what it holds (see core/subpatch.ts) rather than from this file. The audio
// engine plays the modules inside directly, so the module itself makes no sound of its own.
import { AudioModule } from '../audio/AudioModule';
import { moduleColor } from '../core/moduleGroups';
import { subLayout } from '../core/subpatch';
import type { ModuleSpec } from '../core/types';
import { usePanel } from '../ui/context';
import { Grow, Ins, J, K, Knobs, Outs } from '../ui/controls';

/** Never run: the engine sees the modules inside a sub-patch instead (see core/subpatch.ts flatten). */
class SubAudio extends AudioModule {}

/** The chosen knobs, then the inputs, then the outputs on a dark plate. */
function SubPanel() {
  const { mod, a, spec: { def } } = usePanel();
  const cols = mod.sub ? subLayout(mod.sub).cols : 3;
  const count = mod.sub?.patch.modules.length ?? 0;
  return <>
    <button className="sub-open" onClick={() => a.openSub(mod.id)} data-tip-title={`Open ${def.name}`}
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

const sub: ModuleSpec = {
  def: { type: 'sub', name: 'SUB', full: 'Sub-patch', hp: 10, color: moduleColor('sub'), params: [], inputs: [], outputs: [] },
  doc: {
    purpose: 'Several modules wrapped into one, with only the knobs and jacks you chose.',
    about: 'A sub-patch: a group of modules and the cables between them, packed into one module so the rack stays tidy and the group can be reused. It shows only the knobs and jacks chosen for it; everything inside keeps working exactly as before.',
    params: {},
    inputs: {},
    outputs: {},
    usage: [
      'Select the modules to wrap (drag a rectangle across them, or Shift-click their names), then press Ctrl+G or choose Make sub-patch in the module menu.',
      'Cables that crossed into the selection become its input jacks, and cables leaving it become its output jacks, so the sound does not change.',
      'Open it (double-click its name, or the “modules inside” button) to see and change the modules inside, right in the rack. The bar at the top, or Esc, takes you back out.',
      'Choose Jacks and knobs in its menu to name it, rename, add or remove its jacks, and pick which knobs inside to show on its panel.',
      'Ungroup (Ctrl+Shift+G) unpacks it back into the rack for good.',
      'Save to My sub-patches keeps it in this browser; it then appears in the Add module panel, ready to add again.',
    ],
    tips: ['A sub-patch can hold other sub-patches.', 'Bypassing a sub-patch bypasses everything inside it.'],
  },
  audio: SubAudio,
  Panel: SubPanel,
};

export default sub;
