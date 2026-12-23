// The panel of LOOPER (modules/looper.ts).
import { useRef } from 'react';
import type { LoopState } from '../../audio/looperDsp';
import { useAudio } from '../context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../controls';
import { useRaf } from '../hooks';
import type { LooperAudio } from '../../modules/looper';

const STATE_TEXT: Record<LoopState, string> = { empty: 'Empty', rec: 'Recording', play: 'Playing', dub: 'Overdubbing', stop: 'Stopped' };
/** What the Rec button does next, for its caption. */
const REC_NEXT: Record<LoopState, string> = { empty: 'Rec', rec: 'Play', play: 'Dub', dub: 'Play', stop: 'Dub' };

/** State, length and a bar showing where in the loop it is. */
function LoopView() {
  const audio = useAudio<LooperAudio>();
  const text = useRef<HTMLSpanElement>(null), bar = useRef<HTMLSpanElement>(null), btn = useRef<HTMLSpanElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useRaf(() => {
    const m = audio();
    if (!m || !text.current || !bar.current || !box.current || !btn.current) return;
    const s = m.status, pos = m.position();
    const len = s.state === 'rec' ? pos : s.len;
    text.current.textContent = `${STATE_TEXT[s.state]}${len ? ` · ${len.toFixed(1)} s` : ''}${s.queued ? ' · on next beat' : ''}`;
    bar.current.style.width = s.state === 'rec' ? '100%' : s.len ? `${(pos / s.len) * 100}%` : '0';
    box.current.dataset.state = s.state;
    btn.current.textContent = REC_NEXT[s.state];
  });
  return <>
    <div className="loopview" ref={box}>
      <span className="looptext" ref={text}>Empty</span>
      <span className="looptrack"><span className="loopbar" ref={bar} /></span>
    </div>
    <div className="loopbtns">
      <button className="tg looprec" onClick={() => audio()?.press('recN')} aria-label="Record, play or overdub"
        data-tip="Empty: start recording. Recording: close the loop and play it. Playing: overdub. Overdubbing: back to playing." data-tip-title="Rec / Dub">
        <span className="swled" /><span ref={btn}>Rec</span>
      </button>
      <button className="tg" onClick={() => audio()?.press('stopN')} aria-label="Stop or play"
        data-tip="Stops the loop and rewinds it; press again to play from the start." data-tip-title="Stop / Play">■ ▶</button>
      <button className="tg" onClick={() => audio()?.press('clearN')} aria-label="Clear the loop"
        data-tip="Erases the loop, ready for a new recording." data-tip-title="Clear">Clear</button>
    </div>
  </>;
}

/** The panel of LOOPER. */
export default function LooperPanel() {
  return <>
    <LoopView />
    <Knobs cols={3}><K p="level" size="sm" /><K p="dry" size="sm" /><K p="fade" size="sm" /></Knobs>
    <Grow />
    <Ins cols={4}><J p="rec" /><J p="stop" /><J p="clr" /><J p="clk" /></Ins>
    <PortRow><Ins cols={2}><J p="l" /><J p="r" /></Ins><Outs cols={2}><J p="outl" out /><J p="outr" out /></Outs></PortRow>
  </>;
}
