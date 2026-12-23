// The panel of CLOCK (modules/clock.ts).
import { useRef } from 'react';
import { useAudio, usePanel } from '../context';
import { Grow, Ins, J, Outs, T } from '../controls';
import { useRaf } from '../hooks';
import { TempoK } from '../tempoKnob';
import { type ClockAudio, RATIOS } from '../../modules/clock';

/** The panel of CLOCK. */
export default function ClockPanel() {
  const { spec, a } = usePanel();
  const audio = useAudio<ClockAudio>();
  const screen = useRef<HTMLDivElement>(null);
  const beat = useRef<HTMLSpanElement>(null);
  const runLed = useRef<HTMLSpanElement>(null);
  useRaf(() => {
    const m = audio();
    if (!m) return;
    const b = m.bpm();
    if (screen.current) screen.current.textContent = m.external() ? (b ? `EXT ${b.toFixed(0)}` : 'EXT —') : `${b.toFixed(0)} BPM`;
    beat.current?.classList.toggle('lit', m.isRunning() && m.onBeat());
    runLed.current?.classList.toggle('lit', m.isRunning());
  });
  return <>
    <div className="clktop">
      <div className="ddlscreen clkscreen" ref={screen} />
      <span className="sled clkbeat" ref={beat} title="Beat" />
    </div>
    <div className="clkrow">
      <TempoK size="lg" clock="ext" />
      <div className="clkbtns">
        <div className="clkrun"><T p="run" className="sw run" labels={['Run', 'Run']} onToggle={() => a.engine.resume()} /><span className="sled" ref={runLed} title="Running" /></div>
        <button className="sw" data-tip-title="CLOCK Reset" data-tip={spec.doc.extra?.reset.text} onClick={() => { a.engine.resume(); audio()?.reset(); }}>Reset</button>
      </div>
    </div>
    <Grow />
    <Ins cols={3}><J p="ext" /><J p="reset" /><J p="run" /></Ins>
    <Outs cols={5}>
      {RATIOS.slice(0, 4).map(([p]) => <J key={p} p={p} out />)}<J p="reset" out />
      {RATIOS.slice(4).map(([p]) => <J key={p} p={p} out />)}<J p="run" out />
    </Outs>
  </>;
}
