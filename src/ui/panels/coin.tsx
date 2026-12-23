// The panel of COIN (modules/coin.ts).
import { useRef } from 'react';
import { useAudio } from '../context';
import { Grow, Ins, J, K, Outs, PortRow, T } from '../controls';
import { useRaf } from '../hooks';
import { type CoinAudio, CHANNELS } from '../../modules/coin';

/** The A and B lights of one channel. */
function SideLeds({ c }: { c: 1 | 2 }) {
  const audio = useAudio<CoinAudio>();
  const a = useRef<HTMLSpanElement>(null), b = useRef<HTMLSpanElement>(null);
  useRaf(() => {
    const m = audio();
    a.current?.classList.toggle('lit', !!m?.isHigh(c, 'a'));
    b.current?.classList.toggle('lit', !!m?.isHigh(c, 'b'));
  });
  return <div className="coinleds"><span className="sled ca" ref={a} title="A" /><span className="sled cb" ref={b} title="B" /></div>;
}

/** The panel of COIN. */
export default function CoinPanel() {
  return <>
    {CHANNELS.map(c => (
      <div key={c} className="coinch">
        <K p={'prob' + c} />
        <div className="coinside"><SideLeds c={c} /><T p={'tog' + c} labels={['Toggle', 'Toggle']} /><T p={'lat' + c} labels={['Latch', 'Latch']} /></div>
      </div>
    ))}
    <Grow />
    {CHANNELS.map(c => (
      <PortRow key={c}><Ins><J p={'in' + c} /><J p={'p' + c} /></Ins><Outs><J p={'a' + c} out /><J p={'b' + c} out /></Outs></PortRow>
    ))}
  </>;
}
