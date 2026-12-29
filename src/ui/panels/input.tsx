// The panel of INPUT (modules/input.ts).
import { useRef } from 'react';
import { useAudio } from '../context';
import { Grow, J, K, Knobs, Outs, PortRow, T } from '../controls';
import { useRaf } from '../hooks';
import { useMicTrouble } from '../micPermission';
import { type InputAudio, FULL } from '../../modules/input';

/** A level light and the status line. */
function InputState() {
  const audio = useAudio<InputAudio>();
  const led = useRef<HTMLSpanElement>(null), text = useRef<HTMLParagraphElement>(null), trouble = useMicTrouble();
  useRaf(() => {
    const m = audio();
    if (!m) return;
    const v = m.level(), x = Math.min(1, v / FULL), hot = v > FULL * 0.98;
    if (led.current) {
      const c = hot ? 'var(--led-down)' : 'var(--led-up)';
      led.current.style.background = c;
      led.current.style.boxShadow = `0 0 ${2 + 10 * x}px ${c}`;
      led.current.style.opacity = String(m.isLive() || x > 0.001 ? 0.15 + 0.85 * Math.sqrt(x) : 0.1);
    }
    if (text.current && text.current.textContent !== m.status) text.current.textContent = m.status;
  });
  return <>
    <div className="inrow"><T p="on" labels={['On', 'On']} trouble={trouble} /><span className="led" ref={led} title="Input level: red when clipping" /></div>
    <p className="hint instatus" ref={text} />
  </>;
}

/** The panel of INPUT. */
export default function InputPanel() {
  return <>
    <InputState />
    <Knobs cols={2}><K p="gain" size="md" /><T p="clean" labels={['Voice', 'Raw']} /></Knobs>
    <Grow />
    <PortRow><Outs cols={2}><J p="l" out /><J p="r" out /></Outs></PortRow>
  </>;
}
