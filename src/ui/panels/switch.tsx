// The panel of SWITCH (modules/switch.ts).
import { useRef } from 'react';
import { useVoices } from '../context';
import { Grow, Ins, J, Outs, PortRow, T } from '../controls';
import { useRaf } from '../hooks';
import type { SwitchAudio } from '../../modules/switch';

/** The A and B lights. Of several voices they show the one switched last. */
function SideLeds() {
  const voices = useVoices<SwitchAudio>();
  const a = useRef<HTMLSpanElement>(null), b = useRef<HTMLSpanElement>(null);
  useRaf(() => {
    const last = voices().reduce<SwitchAudio | undefined>((x, y) => (x && x.openSince() >= y.openSince() ? x : y), undefined), s = last?.openSide() ?? 0;
    a.current?.classList.toggle('lit', s === 0);
    b.current?.classList.toggle('lit', s === 1);
  });
  return <div className="swleds"><span className="sled" ref={a} title="A open" /><b>A</b><span className="sled" ref={b} title="B open" /><b>B</b></div>;
}

/** The panel of SWITCH. */
export default function SwitchPanel() {
  return <>
    <SideLeds />
    <div className="swbtns"><T p="pick" labels={['A', 'B']} /><T p="tgl" labels={['Hold', 'Toggle']} /></div>
    <Grow />
    <PortRow><Ins cols={1}><J p="sel" /></Ins></PortRow>
    <PortRow><Ins cols={2}><J p="a" /><J p="b" /></Ins><Outs cols={1}><J p="out" out /></Outs></PortRow>
    <PortRow><Ins cols={1}><J p="in" /></Ins><Outs cols={2}><J p="oa" out /><J p="ob" out /></Outs></PortRow>
  </>;
}
