// The panel of RETURN (modules/return.ts).
import { useRef } from 'react';
import { useAudio } from '../context';
import { Grow, J, K, Knobs, Outs, PortRow } from '../controls';
import { useRaf } from '../hooks';
import { type ReturnAudio, FULL } from '../../modules/return';

/** A level light that shows something is being sent. */
function ReturnLight() {
  const audio = useAudio<ReturnAudio>();
  const led = useRef<HTMLSpanElement>(null), text = useRef<HTMLParagraphElement>(null);
  useRaf(() => {
    const m = audio();
    if (!m) return;
    const x = Math.min(1, (4 * m.level()) / FULL); // sends are mostly quiet: a quarter of full scale lights it fully
    if (led.current) {
      led.current.style.background = 'var(--led-up)';
      led.current.style.boxShadow = `0 0 ${2 + 10 * x}px var(--led-up)`;
      led.current.style.opacity = String(0.12 + 0.88 * Math.sqrt(x));
    }
    const says = m.inTrack() ? 'From other tracks: by their → sliders, or all of a group’s.' : 'Silent outside a track.';
    if (text.current && text.current.textContent !== says) text.current.textContent = says;
  });
  return <>
    <div className="inrow"><span className="led" ref={led} title="How loud the sound sent here is" /></div>
    <p className="hint instatus" ref={text} />
  </>;
}

/** The panel of RETURN. */
export default function ReturnPanel() {
  return <>
    <ReturnLight />
    <Knobs cols={1}><K p="gain" size="md" /></Knobs>
    <Grow />
    <PortRow><Outs cols={2}><J p="l" out /><J p="r" out /></Outs></PortRow>
  </>;
}
