// The choice of a sample, in the panels of SAMPLER and MULTI and in dialogs: a button with the sample's name and the colour of its category, which opens the same
// menu of samples as a lane does.
import { useSyncExternalStore } from 'react';
import { listSamples, onSamplesChanged } from '../../audio/samples';
import { sampleShelves } from '../../core/categories';
import { usePanel } from '../context';
import type { Song } from '../../core/song';
import { DropMenu } from '../dropMenu';
import type { TipSource } from '../menuLists';
import { sampleMenu, type SampleMenuActions } from './sampleMenu';

/** The button by itself. value: the sample chosen, and name what it is called. */
export function SampleButton({ song, value, name, tip, onChoose, ...more }: { song: Song; value: string; name: string; tip: TipSource; onChoose(id: string): void } & Pick<SampleMenuActions, 'onNone' | 'onManage'>) {
  const chosen = useSyncExternalStore(onSamplesChanged, listSamples).find(s => s.id === value), menu = () => sampleMenu(song, { onPick: onChoose, ...more }, value);
  return (
    <DropMenu overPage label="Samples" buttonClass="smp-pick" buttonLabel={value ? `Sample: ${name}` : name} buttonTip={tip}
      button={<>{chosen && <i className="pm-bar" style={{ background: sampleShelves.color(chosen) }} />}<span className="smp-picked">{name}</span></>}
      entries={() => menu().read()} onChange={cb => menu().onChange(cb)} />
  );
}

/** The button of a panel. value: the sample chosen; empty: what it says without one; onNone: chooses none, where that is possible. Its tooltip is the module's own on `sample`. */
export function SamplePicker({ value, empty, onChoose, onNone }: { value: string; empty: string; onChoose(id: string): void; onNone?(): void }) {
  const { a, spec } = usePanel(), chosen = useSyncExternalStore(onSamplesChanged, listSamples).find(s => s.id === value), tip = spec.doc.extra!.sample;
  const name = chosen?.name ?? (value ? 'Missing sample' : empty);
  return <SampleButton song={a.song()} value={value} name={name} tip={{ tipTitle: tip.label, title: tip.text }} onChoose={onChoose} onNone={onNone} onManage={() => a.manageSamples(chosen?.id)} />;
}
