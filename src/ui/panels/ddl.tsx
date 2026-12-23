// The panel of DDL-2 (modules/ddl.ts).
import { useRef } from 'react';
import { sec } from '../../core/params';
import { useAudio, usePanel } from '../context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow, T } from '../controls';
import { useRaf } from '../hooks';
import { changedKnob } from '../../core/undoLabels';
import { MODES, MODE_DOCS, type DdlAudio, ratio, freeTime } from '../../modules/ddl';

/** The four modes as a row of buttons. */
function ModePicker() {
  const { mod, spec, a } = usePanel();
  const current = Math.round(mod.params.mode ?? 0);
  return (
    <div className="models ddlmodes" role="radiogroup" aria-label="DDL-2 mode">
      {MODES.map((name, i) => (
        <button key={name} role="radio" aria-checked={i === current} className={'model' + (i === current ? ' on' : '')}
          data-tip-title={`${spec.def.name} mode: ${name}`} data-tip={MODE_DOCS[i]}
          onClick={() => { a.begin(changedKnob(mod, 'mode')); a.setParam(mod.id, 'mode', i); }}>{name}</button>
      ))}
    </div>
  );
}

/** Shows the delay time, or the clock ratio while Sync is patched. */
function TimeDisplay() {
  const { mod } = usePanel();
  const audio = useAudio<DdlAudio>();
  const ref = useRef<HTMLDivElement>(null);
  const time = mod.params.time ?? 0;
  useRaf(() => {
    const el = ref.current;
    if (!el) return;
    const text = audio()?.synced() ? `SYNC ${ratio(time)}` : sec(freeTime(time));
    if (el.textContent !== text) el.textContent = text;
  });
  return <div className="ddlscreen" ref={ref} />;
}

/** The panel of DDL-2. */
export default function DdlPanel() {
  return <>
    <div className="ddltop"><ModePicker /><TimeDisplay /></div>
    <Knobs cols={3}><K p="time" size="lg" /><K p="fb" /><K p="mix" /></Knobs>
    <div className="ddlrow">
      <Knobs cols={4}><K p="tl" size="sm" /><K p="tr" size="sm" /><K p="fba" size="sm" /><K p="mixa" size="sm" /></Knobs>
      <div className="ddlbtns"><T p="fade" labels={['Tape', 'Fade']} /><T p="loop" className="tg ddlloop" labels={['Loop', 'Loop']} /></div>
    </div>
    <Grow />
    <PortRow>
      <Ins cols={5}><J p="inl" /><J p="inr" /><J p="sync" /><J p="loop" /><J p="ret" /><J p="tl" /><J p="tr" /><J p="fb" /><J p="mix" /></Ins>
      <Outs cols={2}><J p="outl" out /><J p="outr" out /><J p="send" out /></Outs>
    </PortRow>
  </>;
}
