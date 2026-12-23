// The panel of MISSING (modules/missing.ts).
import { usePanel } from '../context';
import { Grow, Ins, J, Outs } from '../controls';

/** What is missing, then the jacks its cables use. */
export default function MissingPanel() {
  const { mod, spec: { def } } = usePanel();
  return <>
    <p className="missing-note">
      <b>Not installed here:</b> <code>{mod.missing?.type ?? '?'}</code>.
      Its settings and cables are kept. Install its library and load the instrument again to bring it back.
    </p>
    <Grow />
    {def.inputs.length > 0 && <Ins cols={2}>{def.inputs.map(p => <J key={p.id} p={p.id} />)}</Ins>}
    {def.outputs.length > 0 && <Outs cols={2}>{def.outputs.map(p => <J key={p.id} p={p.id} out />)}</Outs>}
  </>;
}
