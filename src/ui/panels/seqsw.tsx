// The panel of SEQ-SW (modules/seqsw.ts).
import { useRef } from 'react';
import { useAudio, usePanel } from '../context';
import { Grow, Ins, J, K, Outs, PortRow, T } from '../controls';
import { useRaf } from '../hooks';
import { type SeqSwAudio, STEPS } from '../../modules/seqsw';

/** The step lights, one per step; clicking one jumps there. Steps beyond Steps are dimmed. */
function StepLights({ steps }: { steps: number }) {
  const audio = useAudio<SeqSwAudio>();
  const leds = useRef<(HTMLSpanElement | null)[]>([]);
  useRaf(() => {
    const s = audio()?.openStep() ?? 0;
    leds.current.forEach((l, i) => l?.classList.toggle('lit', i === s));
  });
  return (
    <div className="seqswleds">
      {STEPS.map((s, i) => (
        <button key={s} className={'seqswstep' + (i < steps ? '' : ' off')} aria-label={`Go to step ${s}`} title={`Step ${s}: click to go there`}
          onClick={() => audio()?.jump(i)}>
          <span className="sled" ref={el => { leds.current[i] = el; }} />{s}
        </button>
      ))}
    </div>
  );
}

/** The panel of SEQ-SW. */
export default function SeqSwPanel() {
  const { mod } = usePanel();
  return <>
    <div className="seqswtop"><K p="steps" size="sm" /><T p="rnd" labels={['Random', 'Random']} /></div>
    <StepLights steps={Math.round(mod.params.steps ?? 4)} />
    <Grow />
    <PortRow><Ins cols={3}><J p="clk" /><J p="reset" /><J p="in" /></Ins><Outs cols={1}><J p="out" out /></Outs></PortRow>
    <PortRow><Ins cols={4}>{STEPS.map(s => <J key={s} p={'i' + s} />)}</Ins></PortRow>
    <PortRow><Outs cols={4}>{STEPS.map(s => <J key={s} p={'o' + s} out />)}</Outs></PortRow>
  </>;
}
