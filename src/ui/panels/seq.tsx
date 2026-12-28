// The panel of SEQ-8 (modules/seq.ts).
import { useRef } from 'react';
import { noteName } from '../../core/params';
import { usePanel, useAudio } from '../context';
import { RunT } from '../runButton';
import { TempoK } from '../tempoKnob';
import { TrackNoteT, TransposeK } from '../transposeKnobs';
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../controls';
import { useRaf } from '../hooks';
import { TRANSPOSE_JACK } from '../../core/transpose';
import { changedKnob } from '../../core/undoLabels';
import { type SeqAudio, STEP_IDS } from '../../modules/seq';

/** The panel of SEQ-8. */
export default function SeqPanel() {
  const { mod, spec, a } = usePanel();
  const audio = useAudio<SeqAudio>();
  const leds = useRef<(HTMLSpanElement | null)[]>([]);
  useRaf(() => {
    const cur = audio()?.current() ?? -1;
    leds.current.forEach((l, i) => l?.classList.toggle('lit', i === cur));
  });
  return <>
    <div className="s3top">
      <Knobs cols={3}>
        <TempoK />
        <K p="len" />
        <TransposeK />
      </Knobs>
      <div className="s8btns">
        <RunT />
        <TrackNoteT className="sw" />
      </div>
    </div>
    <div className="steps">
      {STEP_IDS.map(i => {
        const on = mod.params['g' + i] >= 0.5;
        return (
          <div key={i} className="step">
            <K p={'p' + i} size="sm" />
            <span className="nn">{noteName(mod.params['p' + i])}</span>
            <button className={'gt' + (on ? ' on' : '')} aria-pressed={on} aria-label={`Gate step ${i + 1}`}
              data-tip={spec.doc.params['g' + i]} data-tip-title={`Step ${i + 1} gate: ${on ? 'on' : 'off'}`}
              onClick={() => { a.begin(changedKnob(mod, 'g' + i)); a.setParam(mod.id, 'g' + i, on ? 0 : 1); }} />
            <span className="sled" ref={el => { leds.current[i] = el; }} />
          </div>
        );
      })}
    </div>
    <Grow />
    <PortRow>
      <Ins cols={3}><J p={TRANSPOSE_JACK} /><J p="clk" /><J p="reset" /></Ins>
      <Outs><J p="gate" out /><J p="voct" out /></Outs>
    </PortRow>
  </>;
}
