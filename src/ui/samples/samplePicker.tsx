// The choice of a sample in the panels of SAMPLER and MULTI: a button with the sample's name and the colour of its category, which opens the same
// menu of samples as a lane does.
import { useSyncExternalStore } from 'react';
import { listSamples, onSamplesChanged } from '../../audio/samples';
import { sampleShelves } from '../../core/categories';
import { usePanel } from '../context';
import { DropMenu } from '../dropMenu';
import { sampleMenu } from './sampleMenu';

/** The button. value: the sample chosen; empty: what it says without one; onNone: chooses none, where that is possible. Its tooltip is the module's own on `sample`. */
export function SamplePicker({ value, empty, onChoose, onNone }: { value: string; empty: string; onChoose(id: string): void; onNone?(): void }) {
  const { a, spec } = usePanel(), chosen = useSyncExternalStore(onSamplesChanged, listSamples).find(s => s.id === value), tip = spec.doc.extra!.sample;
  const name = chosen?.name ?? (value ? 'Missing sample' : empty);
  const menu = () => sampleMenu(a.song(), { onPick: onChoose, onNone, onManage: () => a.manageSamples(chosen?.id) }, value);
  return (
    <DropMenu overPage label="Samples" buttonClass="smp-pick" buttonLabel={value ? `Sample: ${name}` : name} buttonTip={{ tipTitle: tip.label, title: tip.text }}
      button={<>{chosen && <i className="pm-bar" style={{ background: sampleShelves.color(chosen) }} />}<span className="smp-picked">{name}</span></>}
      entries={() => menu().read()} onChange={cb => menu().onChange(cb)} />
  );
}
