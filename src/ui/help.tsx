// The documentation of a module type, in the help window.
import type { ModType, PortDef } from '../core/types';
import { groupColor, groupOf } from '../core/moduleGroups';
import { readable } from '../core/themes';
import { getDef, getSpec } from '../modules';
import { HelpSteps, HelpTerms, HelpWindow } from './helpWindow';
import type { OpenedHelp } from './openHelp';
import { useTheme } from './themes';

const KIND: Record<PortDef['kind'], string> = { audio: 'Audio', cv: 'CV', gate: 'Gate' };

/** The help window of a module type: what it does, how to use it, and every control and jack. */
export function ModuleHelp({ of, type }: { of: OpenedHelp; type: ModType }) {
  const { def, doc } = getSpec(type);
  const family = groupOf(type), theme = useTheme();
  const kin = family.types.filter(t => t !== type).map(t => getDef(t).name);
  // Sequencer step knobs and gates are documented once each, not 16 times
  const params = def.params.filter(p => !/^[pg][1-7]$/.test(p.id));
  const label = (id: string, l: string) => (id === 'p0' ? 'Step pitch (1–8)' : id === 'g0' ? 'Step gate (1–8)' : l);
  const ports = (title: string, list: PortDef[], text: Record<string, string>) => list.length > 0 && (
    <>
      <h3>{title}</h3>
      <HelpTerms of={list.map(p => ({ key: p.id, term: <>{p.label} <small>{KIND[p.kind]}</small></>, text: text[p.id] }))} />
    </>
  );

  return (
    <HelpWindow of={of} title={def.name} accent={{ line: def.color, ink: readable(def.color, theme.colors.dialog) }} head={<>
      <p>{def.full}</p>
      <p className="help-family"><i className="pm-bar" style={{ background: groupColor(family) }} />{family.label}</p>
    </>}>
      <p className="about">{doc.about}</p>
      {kin.length > 0 && <p className="kin">Other {family.label.toLowerCase()} modules: {kin.join(', ')}.</p>}
      <h3>How to use it</h3>
      <HelpSteps of={doc.usage} />
      {params.length > 0 && <>
        <h3>Controls</h3>
        <HelpTerms of={params.map(p => ({ key: p.id, term: label(p.id, p.label), text: doc.params[p.id] }))} />
      </>}
      {doc.extra && <>
        <h3>Other controls</h3>
        <HelpTerms of={Object.entries(doc.extra).map(([key, x]) => ({ key, term: x.label, text: x.text }))} />
      </>}
      {ports('Inputs', def.inputs, doc.inputs)}
      {ports('Outputs', def.outputs, doc.outputs)}
      {doc.tips && <>
        <h3>Tips</h3>
        <ul>{doc.tips.map((t, i) => <li key={i}>{t}</li>)}</ul>
      </>}
    </HelpWindow>
  );
}
