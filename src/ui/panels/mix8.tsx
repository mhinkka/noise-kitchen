// The panel of MIX-8 (modules/mix8.ts).
import { useRef } from 'react';
import { useAudio } from '../context';
import { J, K, T } from '../controls';
import { useRaf } from '../hooks';
import { type Mix8Audio, CH } from '../../modules/mix8';

/** A channel's level light, or a master bar when bar is set. */
function Meter({ get, bar }: { get(): number; bar?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useRaf(() => {
    const el = ref.current, v = get();
    if (!el) return;
    if (bar) el.style.height = v * 100 + '%';
    else { el.style.opacity = String(0.1 + 0.9 * v); el.style.background = v > 0.93 ? 'var(--hot)' : 'var(--good)'; }
  });
  return bar ? <div><span ref={ref} /></div> : <span className="m8led" ref={ref} />;
}

/** The panel of MIX-8. */
export default function Mix8Panel() {
  const audio = useAudio<Mix8Audio>();
  return (
    <div className="m8">
      {CH.map(c => (
        <div key={c} className="m8ch">
          <div className="m8n">{c}<Meter get={() => audio()?.channelMeter(c) ?? 0} /></div>
          <div className="m8k"><K p={'lvl' + c} size="sm" /><K p={'pan' + c} size="sm" /><K p={'a' + c} size="sm" /><K p={'b' + c} size="sm" /></div>
          <div className="m8b"><T p={'mute' + c} className="tg m8mute" labels={['M', 'M']} /><T p={'solo' + c} className="tg m8solo" labels={['S', 'S']} /></div>
          <div className="m8j"><J p={'l' + c} /><J p={'r' + c} /><J p={'lc' + c} /><J p={'pc' + c} /></div>
        </div>
      ))}
      <div className="m8master">
        <div className="m8mk">
          <K p="reta" size="sm" /><K p="retb" size="sm" />
          <div className="vu m8vu">{[0, 1].map(i => <Meter key={i} bar get={() => audio()?.outMeter(i) ?? 0} />)}</div>
          <K p="master" />
        </div>
        <div className="m8mj">
          <div className="ports outs" style={{ '--c': 4 } as React.CSSProperties}><J p="sal" out /><J p="sar" out /><J p="sbl" out /><J p="sbr" out /></div>
          <div className="ports" style={{ '--c': 4 } as React.CSSProperties}><J p="ral" /><J p="rar" /><J p="rbl" /><J p="rbr" /></div>
          <div className="ports outs" style={{ '--c': 2 } as React.CSSProperties}><J p="outl" out /><J p="outr" out /></div>
        </div>
      </div>
    </div>
  );
}
