// The panel of DIV (modules/div.ts).
import { useRef } from 'react';
import { RATIOS, ratioLabel } from '../../audio/clockRatio';
import { useAudio, usePanel } from '../context';
import { Grow, Ins, J, K, Outs, PortRow } from '../controls';
import { useRaf } from '../hooks';
import { type Channel, type DivAudio, CHANNELS } from '../../modules/div';

/** One output's ratio knob, the ratio as text, and a light that shows its gates. */
function DivChannel({ c }: { c: Channel }) {
  const { mod } = usePanel();
  const audio = useAudio<DivAudio>();
  const led = useRef<HTMLSpanElement>(null);
  useRaf(() => led.current?.classList.toggle('lit', !!audio()?.isHigh(c)));
  return (
    <div className="divch">
      <K p={'r' + c} size="sm" />
      <div className="divread">
        <span className="divval">{ratioLabel(RATIOS[Math.round(mod.params['r' + c] ?? 8)] ?? 1)}</span>
        <span className="sled" ref={led} title={`Output ${c}`} />
      </div>
    </div>
  );
}

/** The panel of DIV. */
export default function DivPanel() {
  return <>
    <div className="divgrid">{CHANNELS.map(c => <DivChannel key={c} c={c} />)}</div>
    <Grow />
    <PortRow><Ins cols={1}><J p="clk" /><J p="reset" /></Ins><Outs cols={2}>{CHANNELS.map(c => <J key={c} p={'o' + c} out />)}</Outs></PortRow>
  </>;
}
