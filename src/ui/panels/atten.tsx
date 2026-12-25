// The panel of ATTEN (modules/atten.ts).
import { useRef } from 'react';
import { useAudio } from '../context';
import { Grow, Ins, J, K, Outs, PortRow } from '../controls';
import { useRaf } from '../hooks';
import { type AttenAudio, LIMIT, CHANNELS } from '../../modules/atten';

/** A bicolour light: red for a positive voltage, green for a negative one, brighter towards ±10 V. */
function PolarityLed({ ch }: { ch: 1 | 2 }) {
  const audio = useAudio<AttenAudio>();
  const ref = useRef<HTMLSpanElement>(null);
  useRaf(() => {
    const el = ref.current, v = audio()?.level(ch) ?? 0;
    if (!el) return;
    const c = v >= 0 ? 'var(--led-down)' : 'var(--led-up)', x = Math.min(1, Math.abs(v) / LIMIT);
    el.style.background = c;
    el.style.boxShadow = `0 0 ${2 + 10 * x}px ${c}`;
    el.style.opacity = String(0.12 + 0.88 * Math.sqrt(x));
  });
  return <span className="led" ref={ref} title={`Channel ${ch} output polarity`} />;
}

/** The panel of ATTEN. */
export default function AttenPanel() {
  return <>
    {CHANNELS.map(c => (
      <div key={c} className="atch">
        <K p={'att' + c} /><div className="atoff"><PolarityLed ch={c} /><K p={'off' + c} size="sm" /></div>
      </div>
    ))}
    <Grow />
    <PortRow><Ins cols={1}><J p="in1" /><J p="in2" /></Ins><Outs cols={1}><J p="out1" out /><J p="out2" out /></Outs></PortRow>
  </>;
}
