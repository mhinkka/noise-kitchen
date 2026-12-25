// The panel of S&H (modules/sh.ts).
import { useRef } from 'react';
import { useAudio } from '../context';
import { Grow, Ins, J, Outs, PortRow, T } from '../controls';
import { useRaf } from '../hooks';
import { type ShAudio, CHANNELS } from '../../modules/sh';

/** A light showing the held voltage: red when positive, green when negative, brighter towards ±5 V. */
function HeldLed({ ch }: { ch: 1 | 2 }) {
  const audio = useAudio<ShAudio>();
  const ref = useRef<HTMLSpanElement>(null);
  useRaf(() => {
    const el = ref.current, v = audio()?.level(ch) ?? 0;
    if (!el) return;
    const c = v >= 0 ? 'var(--led-down)' : 'var(--led-up)', x = Math.min(1, Math.abs(v) / 5);
    el.style.background = c;
    el.style.boxShadow = `0 0 ${2 + 10 * x}px ${c}`;
    el.style.opacity = String(0.12 + 0.88 * Math.sqrt(x));
  });
  return <span className="led" ref={ref} title={`Channel ${ch} held voltage`} />;
}

/** The panel of S&H. */
export default function ShPanel() {
  return <>
    {CHANNELS.map(c => (
      <div key={c} className="utilch">
        <span className="utiln">{c}</span>
        <HeldLed ch={c} />
        <T p={'th' + c} labels={['Track', 'Track']} />
      </div>
    ))}
    <Grow />
    {CHANNELS.map(c => (
      <PortRow key={c}><Ins><J p={'in' + c} /><J p={'trig' + c} /></Ins><Outs cols={1}><J p={'out' + c} out /></Outs></PortRow>
    ))}
  </>;
}
