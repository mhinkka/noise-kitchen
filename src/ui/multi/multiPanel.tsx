// MULTI's panel: the list of its samples with the notes they play for, the wave and the settings of the one chosen, and its two envelopes.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { MultiAudio } from '../../audio/multiAudio';
import { listSamples, onSamplesChanged } from '../../audio/samples';
import { zoneSounds } from '../../audio/zoneSounds';
import { addZone, changeZone, EMPTY_MULTI, MAX_GAIN, MAX_ZONES, removeZone, tunedTo, type Zone } from '../../core/multi';
import { bip, param, pct } from '../../core/params';
import { pitchName } from '../../core/scales';
import type { Loop } from '../../core/wavFile';
import { useAudio, usePanel, useVoices } from '../context';
import { Grow, Ins, J, K, Outs } from '../controls';
import { useRaf } from '../hooks';
import { SamplePicker } from '../samples/samplePicker';
import { EnvelopeEditor, type EnvelopeKind } from './envelopeEditor';
import { zoneFacts } from './loadZones';
import { usePlaying } from './usePlaying';
import { ZoneKnob } from './zoneKnob';
import { ZoneWave, type PlainWave } from './zoneWave';

const noteParam = (id: string, label: string, def: number) => param(id, label, 0, 127, def, { step: 1, fmt: v => pitchName(Math.round(v)) });
/** The settings of a zone, as small knobs. */
const ZONE_KNOBS = [
  { pd: noteParam('low', 'Lowest', 0), tip: 'The lowest note this sample plays for.' },
  { pd: noteParam('high', 'Highest', 127), tip: 'The highest note this sample plays for. Where two samples have the same note, the one higher in the list plays it.' },
  { pd: noteParam('root', 'Root', 60), tip: 'The note at which the sample sounds as it was recorded. Other notes play it faster or slower.' },
  { pd: param('cents', 'Fine', -100, 100, 0, { step: 1, fmt: v => `${v > 0 ? '+' : ''}${Math.round(v)} ct` }), tip: 'Fine tuning, in hundredths of a semitone.' },
  { pd: param('gain', 'Volume', 0, MAX_GAIN, 1, { fmt: pct }), tip: 'The volume of this sample beside the others.' },
  { pd: param('pan', 'Pan', -1, 1, 0, { fmt: bip }), tip: 'Where this sample is between left (−100%) and right (+100%).' },
] as const;
const ENVELOPES: Record<'vol' | 'pan', EnvelopeKind> = {
  vol: { name: 'Volume', low: 0, hold: 1, end: 0, say: pct },
  pan: { name: 'Pan', low: -1, hold: 0, end: 0, say: bip },
};
type Tab = 'zones' | 'vol' | 'pan';
const TABS: [Tab, string][] = [['zones', 'Samples'], ['vol', 'Volume'], ['pan', 'Pan']];
const rangeText = (z: Zone) => (z.low === z.high ? pitchName(z.low) : `${pitchName(z.low)} – ${pitchName(z.high)}`);

/** A sample as it is, for its picture; null until it is there. */
function usePlainWave(ctx: BaseAudioContext, sample: string | undefined, list: unknown): PlainWave | null {
  const [wave, setWave] = useState<{ of: string; wave: PlainWave | null }>();
  useEffect(() => {
    if (!sample) return;
    let on = true;
    void zoneSounds.sample(ctx, sample).then(p => {
      if (on) setWave({ of: sample, wave: p && { data: p.buffer.getChannelData(0), frames: Math.round(p.buffer.length / p.scale), secs: p.buffer.duration } });
    });
    return () => { on = false; };
  }, [ctx, sample, list]);
  return wave && wave.of === sample ? wave.wave : null;
}

/** Opens files; several at once where they are added. */
function FileButton({ text, many, onFiles }: { text: string; many?: boolean; onFiles(f: File[]): void }) {
  const X = usePanel().spec.doc.extra!.file;
  return (
    <label className="tg file" data-tip={X.text} data-tip-title={X.label}>{text}
      <input type="file" multiple={many} accept="audio/*,.wav,.mp3,.ogg,.flac,.aif,.aiff,.m4a" onChange={e => { const f = [...e.target.files ?? []]; e.target.value = ''; if (f.length) onFiles(f); }} />
    </label>
  );
}

/** Plays a zone at its root note while it is held. lit: whether the zone is heard now. */
function PlayZone({ zone, lit }: { zone: Zone; lit(): boolean }) {
  const { a, spec } = usePanel(), audio = useAudio<MultiAudio>(), held = useRef(false), led = useRef<HTMLSpanElement>(null), X = spec.doc.extra!.play;
  useRaf(() => led.current?.classList.toggle('lit', lit()));
  const play = (on: boolean) => {
    if (held.current === on) return;
    held.current = on;
    a.engine.resume();
    audio()?.audition(on ? zone : null);
  };
  const isKey = (e: React.KeyboardEvent) => e.key === ' ' || e.key === 'Enter';
  return (
    <button className="tg play" data-tip={X.text} data-tip-title={X.label}
      onPointerDown={e => { if (e.button) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); play(true); }}
      onPointerUp={() => play(false)} onPointerCancel={() => play(false)}
      onKeyDown={e => { if (isKey(e) && !e.repeat) { e.preventDefault(); play(true); } }} onKeyUp={e => { if (isKey(e)) play(false); }} onBlur={() => play(false)}>
      <span className="sled" ref={led} />Play
    </button>
  );
}

const LOOPS: [string, string][] = [['', 'No loop'], ['forward', 'Forwards'], ['both', 'To and fro']];

/** The sample chosen: its wave, its loop and its settings. */
function ZoneEditor({ zone, index, list }: { zone: Zone; index: number; list: unknown }) {
  const { mod, a, spec } = usePanel(), X = spec.doc.extra!, notes = usePlaying(), playing = () => notes(index), wave = usePlainWave(a.engine.ctx, zone.sample, list);
  const known = listSamples().some(s => s.id === zone.sample);
  const set = (change: Partial<Zone>, label?: string) => a.changeMulti(mod.id, m => changeZone(m, index, change), label);
  const setKind = (kind: string) => set({ loop: kind ? { from: 0, to: wave?.frames ?? 1, ...zone.loop, kind: kind as Loop['kind'] } : undefined }, 'Changed the loop of a sample');
  const setMark = (mark: 'from' | 'to', text: string) => {
    const n = Math.round(Number(text)), l = zone.loop!;
    if (Number.isFinite(n) && n >= 0 && text.trim()) set({ loop: mark === 'from' ? { ...l, from: Math.min(n, l.to - 1) } : { ...l, to: Math.min(wave?.frames ?? n, Math.max(n, l.from + 1)) } }, 'Moved the loop of a sample');
  };
  return <>
    <ZoneWave zone={zone} playing={playing} wave={wave} note={known ? 'Loading…' : 'Sample missing: load the file again'} tip={X.wave.text} onBegin={() => a.begin('Moved the loop of a sample')} onLoop={loop => set({ loop })} />
    <div className="smprow">
      <SamplePicker value={zone.sample} empty="Sample" onChoose={id => set({ sample: id, loop: zoneFacts(id).loop }, 'Chose a sample for MULTI')} />
      <PlayZone zone={zone} lit={() => playing().length > 0} />
      <button className="tg" disabled={!wave} data-tip={X.analyse.text} data-tip-title={X.analyse.label} onClick={() => a.analyse({
        sample: zone.sample, loop: zone.loop, use: {
          label: 'Use in MULTI', tip: 'Sets Root and Fine of this sample to the note found, so that it plays in tune.',
          use: note => a.changeMulti(mod.id, m => (m.zones[index]?.sample === zone.sample ? changeZone(m, index, tunedTo(note)) : m), 'Tuned a sample to its own note'),
        },
      })}>Analyse</button>
    </div>
    <div className="smprow mlt-loop">
      <select aria-label="Loop" value={zone.loop?.kind ?? ''} disabled={!wave} data-tip={X.loop.text} data-tip-title={X.loop.label} onChange={e => setKind(e.target.value)}>
        {LOOPS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
      </select>
      {zone.loop && (['from', 'to'] as const).map(m => (
        <label key={`${m} ${zone.loop![m]}`}>{m}<input type="text" inputMode="numeric" defaultValue={zone.loop![m]} aria-label={`Loop ${m}, in samples`} data-tip={X.marks.text} data-tip-title={X.marks.label}
          onBlur={e => { if (e.target.value !== String(zone.loop![m])) setMark(m, e.target.value); }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>
      ))}
    </div>
    <div className="mlt-knobs">
      {ZONE_KNOBS.map(({ pd, tip }) => <ZoneKnob key={pd.id} pd={pd} value={zone[pd.id as 'low']} tip={tip} undo={`Changed ${pd.label} of a sample`} onChange={v => set({ [pd.id]: v })} />)}
    </div>
  </>;
}

/** The panel. */
export function MultiPanel() {
  const { mod, a, spec } = usePanel(), voices = useVoices<MultiAudio>(), X = spec.doc.extra!, multi = mod.multi ?? EMPTY_MULTI, list = useSyncExternalStore(onSamplesChanged, listSamples), playing = usePlaying();
  const [tab, setTab] = useState<Tab>('zones'), [chosen, setChosen] = useState(0), [over, setOver] = useState<number | null>(null);
  const at = Math.min(chosen, multi.zones.length - 1), zone = multi.zones[at], full = multi.zones.length >= MAX_ZONES;
  const rows = useRef<HTMLDivElement>(null);
  useRaf(() => rows.current?.querySelectorAll('.mlt-lit').forEach((l, i) => l.classList.toggle('lit', playing(i).length > 0)));
  const add = (id: string) => {
    a.changeMulti(mod.id, m => addZone(m, zoneFacts(id)).multi, 'Added a sample to MULTI');
    setChosen(addZone(multi, zoneFacts(id)).index);
  };
  const files = (e: React.DragEvent) => e.dataTransfer.types.includes('Files');
  /** Takes files dropped on a zone, or with −1 on the rest of the panel. */
  const dropOn = (i: number) => ({
    onDragOver: (e: React.DragEvent) => { if (files(e)) { e.preventDefault(); e.stopPropagation(); if (over !== i) setOver(i); } },
    onDrop: (e: React.DragEvent) => { if (!files(e)) return; e.preventDefault(); e.stopPropagation(); setOver(null); a.loadZones(mod.id, [...e.dataTransfer.files], i < 0 ? undefined : i); },
  });
  return (
    <div className={'smp mlt' + (over === -1 ? ' drop' : '')} {...dropOn(-1)} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null); }}>
      <div className="mlt-tabs" role="tablist">
        {TABS.map(([id, text]) => <button key={id} role="tab" aria-selected={tab === id} data-tip={X[id].text} data-tip-title={X[id].label} className={'tg' + (tab === id ? ' on' : '')} onClick={() => setTab(id)}>{text}{id !== 'zones' && <span className={'swled' + (multi[id] ? ' lit' : '')} />}</button>)}
      </div>
      {tab === 'zones' ? <div className="mlt-cols">
        <div className="mlt-left">
        <div className="mlt-rows" ref={rows} role="listbox" aria-label="Samples">
          {multi.zones.map((z, i) => {
            const s = list.find(x => x.id === z.sample);
            return (
              <div key={i} role="option" aria-selected={i === at} tabIndex={0} className={'mlt-row' + (i === at ? ' on' : '') + (over === i ? ' drop' : '')} data-tip={X.row.text} data-tip-title={s?.name ?? 'Missing sample'}
                onClick={() => setChosen(i)}
                onDoubleClick={e => { if (!(e.target as Element).closest('button')) a.showSample(z.sample); }}
                onKeyDown={e => { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); if (e.key === 'Enter' && i === at) a.showSample(z.sample); else setChosen(i); }} {...dropOn(i)}>
                <i className="mlt-lit" />
                <span className="mlt-name">{s?.name ?? 'Missing sample'}</span><span className="mlt-range">{rangeText(z)}</span>
                <button aria-label={`Take out ${s?.name ?? 'the missing sample'}`} data-tip="Takes this sample out of MULTI. It stays in this browser."
                  onClick={e => { e.stopPropagation(); a.changeMulti(mod.id, m => removeZone(m, i), 'Took a sample out of MULTI'); if (i < at) setChosen(at - 1); }}>×</button>
              </div>
            );
          })}
          {!multi.zones.length && <p className="mlt-none">Add a sample below, or drop audio files here.</p>}
        </div>
        {!full && <div className="smprow"><SamplePicker value="" empty="Add a sample…" onChoose={add} /><FileButton text="Load files" many onFiles={f => a.loadZones(mod.id, f)} /></div>}
        {multi.zones.length > 0 && <button className="tg" data-tip={X.notes.text} data-tip-title={X.notes.label} onClick={() => a.findNotes(mod.id)}>Find the notes</button>}
        </div>
        <div className="mlt-right">{zone && <ZoneEditor key={at} zone={zone} index={at} list={list} />}</div>
      </div> : <EnvelopeEditor key={tab} env={multi[tab]} kind={ENVELOPES[tab]} places={() => voices().flatMap(v => v.playing()).flatMap(n => n.envelope(tab) ?? [])} onBegin={a.begin} onChange={(e, label) => a.changeMulti(mod.id, m => ({ ...m, [tab]: e }), label)} />}
      <Grow />
      <div className="mlt-bottom">
        <div className="mlt-main"><K p="pitch" size="sm" /><K p="rel" size="sm" /><K p="level" size="sm" /></div>
        <Ins cols={5}><J p="gate" /><J p="voct" /><J p="vel" /><J p="start" /></Ins><Outs cols={2}><J p="l" out /><J p="r" out /></Outs>
      </div>
    </div>
  );
}
