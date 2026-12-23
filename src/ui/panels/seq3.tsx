// The panel of SEQ-3x8 (modules/seq3.ts).
import { useRef } from 'react';
import { noteName } from '../../core/params';
import { usePanel, useAudio } from '../context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow, T } from '../controls';
import { useRaf } from '../hooks';
import { TempoK } from '../tempoKnob';
import { changedKnob } from '../../core/undoLabels';
import { RANGES, type Seq3Audio, STEP_IDS } from '../../modules/seq3';

/** Readout under a row 1 knob: the note with Snap on, otherwise the voltage. */
function readout(v: number, range: number, snap: boolean) {
  const [lo, hi] = RANGES[Math.round(range)] ?? RANGES[0];
  const volts = lo + v * (hi - lo);
  return snap ? noteName(Math.round(volts * 12)) : volts.toFixed(1);
}

/** The panel of SEQ-3x8. */
export default function Seq3Panel() {
  const { mod, spec, a } = usePanel();
  const audio = useAudio<Seq3Audio>();
  const leds = useRef<(HTMLSpanElement | null)[]>([]);
  const runLed = useRef<HTMLSpanElement>(null);
  useRaf(() => {
    const m = audio(), cur = m?.current() ?? -1;
    leds.current.forEach((l, i) => l?.classList.toggle('lit', i === cur));
    runLed.current?.classList.toggle('lit', !!m?.isRunning());
  });
  const P = mod.params;
  return <>
    <div className="s3top">
      <Knobs cols={4}><TempoK size="sm" clock="clk" /><K p="tcv" size="sm" /><K p="steps" size="sm" /><K p="range" size="sm" /></Knobs>
      <div className="s3btns">
        <T p="run" className="sw run" labels={['Run', 'Run']} onToggle={() => a.engine.resume()} />
        <span className="sled s3run" ref={runLed} title="Running" />
        <button className="sw" data-tip-title="SEQ-3x8 Reset" data-tip={spec.doc.extra?.reset.text} onClick={() => { a.engine.resume(); audio()?.reset(); }}>Reset</button>
        <T p="thru" className="tg" labels={['Clk thru', 'Clk thru']} />
        <T p="snap" className="tg" labels={['Snap', 'Snap']} />
      </div>
    </div>
    <div className="steps s3">
      {STEP_IDS.map(i => {
        const on = P['t' + i] >= 0.5, inPattern = i < P.steps;
        return (
          <div key={i} className={'step' + (inPattern ? '' : ' off')}>
            <K p={'a' + i} size="sm" />
            <span className="nn">{readout(P['a' + i], P.range, P.snap >= 0.5)}</span>
            <K p={'b' + i} size="sm" />
            <K p={'c' + i} size="sm" />
            <div className="s3gt"><button className={'gt' + (on ? ' on' : '')} aria-pressed={on} aria-label={`Trigger step ${i + 1}`}
              data-tip={spec.doc.params['t' + i]} data-tip-title={`Step ${i + 1} trigger: ${on ? 'on' : 'off'}`}
              onClick={() => { a.begin(changedKnob(mod, 't' + i)); a.setParam(mod.id, 't' + i, on ? 0 : 1); }} />
            <span className="sled" ref={el => { leds.current[i] = el; }} /></div>
          </div>
        );
      })}
    </div>
    <div className="s3outs"><Outs cols={8}>{STEP_IDS.map(i => <J key={i} p={'s' + i} out />)}</Outs></div>
    <Grow />
    <PortRow>
      <Ins cols={5}><J p="tempo" /><J p="clk" /><J p="reset" /><J p="run" /><J p="steps" /></Ins>
      <Outs cols={8}><J p="trig" out /><J p="cv1" out /><J p="cv2" out /><J p="cv3" out /><J p="clk" out /><J p="reset" out /><J p="run" out /><J p="steps" out /></Outs>
    </PortRow>
  </>;
}
