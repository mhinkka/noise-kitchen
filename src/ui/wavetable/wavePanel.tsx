// The panel of WAVE (modules/wave.ts): the choice of a wavetable, its picture, the knobs, and the way into the editor.
import { useState, useSyncExternalStore } from 'react';
import { listSamples, onSamplesChanged, sampleName } from '../../audio/samples';
import { builtinTable, isDrawn, isLoaded, waveName } from '../../core/wavetable';
import { BUILTIN_TABLES } from '../../core/wavetables/builtin';
import { usePanel } from '../context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow, T } from '../controls';
import { DropMenu } from '../dropMenu';
import { ModeButtons } from '../modeButtons';
import { WARP_DOCS, WARPS } from '../../core/waveWarp';
import type { MenuItem } from '../menuLists';
import { TablePicture } from './tablePicture';
import { useTable } from './useTable';
import { useWaveSources, type WaveSources } from './useWaveSources';
import { WaveEditor } from './waveEditor';

/** The button with the name of the table, which opens the menu of all tables. */
function TablePicker({ onEdit, sources }: { onEdit(): void; sources: WaveSources }) {
  useSyncExternalStore(onSamplesChanged, listSamples); // a file may be renamed
  const { mod, a, spec } = usePanel(), own = isDrawn(mod.wave), now = builtinTable(mod.wave), name = waveName(mod.wave, sampleName), tip = spec.doc.extra!.table;
  const about = own ? 'Drawn by you, and kept in the instrument.' : isLoaded(mod.wave) ? 'From a file, kept in this browser among the samples.' : now.about;
  const mine: MenuItem[] = own ? [{ key: 'own', label: name, tipTitle: name, title: `${about} Choose it to edit it.`, holdTip: true, cur: true, sep: true, onSelect: onEdit }] : [];
  return (
    <DropMenu overPage label="Wavetables" buttonClass="smp-pick" buttonLabel={`Wavetable: ${name}`} buttonTip={{ tipTitle: `${tip.label}: ${name}`, title: `${about} ${tip.text}` }}
      button={<span className="smp-picked">{name}</span>}
      entries={() => [...mine, ...BUILTIN_TABLES.map((t, i): MenuItem => ({ key: t.id, label: t.name, tipTitle: t.name, title: t.about, holdTip: true, sep: i === BUILTIN_TABLES.length - 1, cur: !own && !isLoaded(mod.wave) && t === now, onSelect: () => a.setWave(mod.id, { built: t.id }, `Chose the wavetable “${t.name}”`) })), ...sources.entries()]} />
  );
}

/** The panel. */
export function WavePanel() {
  const [editing, setEditing] = useState(false), edit = () => { if (able) setEditing(true); }, { mod, spec } = usePanel(), tip = spec.doc.extra!.edit, sources = useWaveSources();
  const table = useTable(mod.wave), able = !!table && table !== 'missing', [over, setOver] = useState(false);
  return <>
    <div className="wt-top"><TablePicker onEdit={edit} sources={sources} /><T p="smooth" /><button className="tg" disabled={!able} aria-label="Edit the wavetable" data-tip={tip.text} data-tip-title={tip.label} onClick={edit}>Edit…</button></div>
    <div className="wt-mid-row">
      <div className={'wt-pic' + (over ? ' wt-drop' : '')}
        onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }}
        onDragLeave={() => setOver(false)}
        onDrop={e => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) sources.open(f); }}>
        <TablePicture onEdit={edit} />
      </div>
      <div className="wt-warp">
        <ModeButtons p="kind" names={WARPS} docs={WARP_DOCS} what="warp" className="wt-warps" />
        <Knobs cols={2}><K p="warp" size="sm" /><K p="wcv" size="sm" /></Knobs>
      </div>
    </div>
    {editing && able && <WaveEditor onSound={sources.fromSound} onClose={() => setEditing(false)} />}
    {sources.dialog}
    <Knobs cols={7}><K p="freq" size="lg" /><K p="fine" size="sm" /><K p="fm" size="sm" /><K p="pos" size="lg" /><K p="pcv" size="sm" /><K p="uni" size="sm" /><K p="det" size="sm" /></Knobs>
    <Grow />
    <PortRow><Ins cols={5}><J p="voct" /><J p="fm" /><J p="pos" /><J p="warp" /><J p="sync" /></Ins><Outs cols={2}><J p="out" out /><J p="out2" out /></Outs></PortRow>
  </>;
}
