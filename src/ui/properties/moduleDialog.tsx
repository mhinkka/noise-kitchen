// The Module properties dialog: what a module is, its knobs with their values, its jacks with what is plugged into them, and the samples and modules in it.
// It only tells: knobs are turned on the panel. It opens from Instrument properties, from the tooltips of the Add module panel, and from the menu of a module.
import { useState } from 'react';
import { sampleName } from '../../audio/samples';
import { controlsOf, jacksOf, moduleFacts, samplesPlayed, type ControlFact, type JackEnd, type JackFact } from '../../core/moduleFacts';
import { groupColor, groupOf } from '../../core/moduleGroups';
import { moduleSummary, modulesAt, type FoundModules } from '../../core/instrumentInfo';
import { defOf, specOf } from '../../core/subpatch';
import type { ModType, ModuleState } from '../../core/types';
import { HelpButton } from '../helpButton';
import { ModuleChips } from '../moduleChips';
import { Facts } from '../samples/sampleFacts';
import { UsedSamples } from '../samples/usedSamples';
import { SmallDialog } from '../smallDialog';
import { TIP_PRESS } from './tipOpens';

const KIND: Record<JackFact['kind'], string> = { audio: 'audio', cv: 'CV', gate: 'gate' };

/** One knob: its value, with what a new module has and how far it goes. */
const Control = ({ c }: { c: ControlFact }) => (
  <div data-tip={c.about} data-tip-title={c.label}>
    <dt>{c.label}</dt>
    <dd><b>{c.value}</b><small>{[c.range, ...(c.normal === undefined ? [] : [`${c.normal} in a new one`]), ...c.moved].join(' · ')}</small></dd>
  </div>
);

/** The module at the other end of a cable, in its colour, and its jack. A click opens its properties. */
const End = ({ e, onOpen }: { e: JackEnd; onOpen(): void }) => (
  <button type="button" className="modchip" style={{ '--mc': e.color } as React.CSSProperties} {...{ [TIP_PRESS]: '' }} data-tip={specOf(e.module).doc.purpose} data-tip-title={`${e.name} · ${defOf(e.module).full}`} onClick={onOpen}>{e.name}<small>{e.jack}</small></button>
);

/** One jack: what it carries, and where its cables go. */
const Jack = ({ j, placed, onModule }: { j: JackFact; placed: boolean; onModule(m: ModuleState): void }) => (
  <div data-tip={j.about} data-tip-title={j.label}>
    <dt>{j.label}</dt>
    <dd>{placed && (j.to.length ? j.to.map((e, i) => <End key={i} e={e} onOpen={() => onModule(e.module)} />) : <span className="mpr-free">Not patched</span>)}<small>{KIND[j.kind]}</small></dd>
  </div>
);

/** The dialog. of: the module, or all of one kind in an instrument, one of which is chosen in it, with the patch they are in; a module that is in none is told as a new one. onSample, onModules and onHelp open the properties of a sample and of modules inside, and the documentation. */
export function ModuleDialog({ of: { modules, patch }, onSample, onModules, onHelp, onClose }: {
  of: FoundModules; onSample(id: string): void; onModules(found: FoundModules): void; onHelp(type: ModType): void; onClose(): void;
}) {
  const [at, setAt] = useState(0);
  const m = modules[at], d = defOf(m), spec = specOf(m), { doc } = spec, family = groupOf(m.type);
  const controls = controlsOf(m), ins = jacksOf(m, false, patch), outs = jacksOf(m, true, patch), samples = samplesPlayed(m);
  const jacks = (title: string, list: JackFact[]) => list.length > 0 && <><h3>{title}</h3><dl className="mpr-list">{list.map(j => <Jack key={j.id} j={j} placed={!!patch} onModule={x => onModules({ modules: [x], patch })} />)}</dl></>;
  return (
    <SmallDialog id="mpr-title" title="Module properties" className="mpr" resizable={{ w: 320, h: 300 }} onCancel={onClose}
      buttons={<button autoFocus className="primary" onClick={onClose}>Close</button>}>
      {modules.length > 1 && (
        <label className="mpr-which">Which one
          <select value={at} onChange={e => setAt(+e.target.value)}>{modules.map((x, i) => <option key={x.id} value={i}>{defOf(x).name} {i + 1} of {modules.length}</option>)}</select>
        </label>
      )}
      <Facts facts={[['Name', <span className="mpr-name">{d.name}<HelpButton of={spec} onOpen={() => onHelp(m.type)} /></span>], ['Kind', d.full], ['Family', <><i className="pm-bar pm-inline" style={{ background: groupColor(family) }} />{family.label}</>], ['For', doc.purpose], ...moduleFacts(m, sampleName)]} />
      {m.sub && <><h3>Modules inside</h3><ModuleChips uses={moduleSummary(m.sub.patch)} onPick={path => { const f = modulesAt(m.sub!.patch, path); if (f) onModules(f); }} /></>}
      {samples.length > 0 && <><h3>Samples</h3><UsedSamples list={samples} onSample={onSample} /></>}
      {controls.length > 0 && <><h3>{patch ? 'Controls' : 'Controls, as in a new one'}</h3><dl className="mpr-list">{controls.map(c => <Control key={c.id} c={c} />)}</dl></>}
      {jacks('Inputs', ins)}
      {jacks('Outputs', outs)}
    </SmallDialog>
  );
}
