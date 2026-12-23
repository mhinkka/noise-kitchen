// The panel of LOGIC (modules/logic.ts).
import { useAudio } from '../context';
import { Grow, Ins, J, K, LabeledLed, Outs, PortRow } from '../controls';
import type { LogicAudio } from '../../modules/logic';

/** The panel of LOGIC. */
export default function LogicPanel() {
  const audio = useAudio<LogicAudio>();
  const led = (p: string, label: string) => <LabeledLed label={label} get={() => (audio()?.isHigh(p) ? 1 : 0)} />;
  return <>
    <div className="logicleds">{led('a', 'A')}{led('b', 'B')}{led('and', 'And')}{led('or', 'Or')}{led('xor', 'Xor')}</div>
    <Ins><J p="a" /><J p="b" /></Ins>
    <Outs cols={3}><J p="and" out /><J p="or" out /><J p="xor" out /></Outs>
    <div className="logicsep" />
    <div className="logiccmp"><K p="th" size="sm" />{led('gt', 'In > Th')}</div>
    <Grow />
    <PortRow><Ins cols={1}><J p="in" /></Ins><Outs cols={2}><J p="gt" out /><J p="lt" out /></Outs></PortRow>
  </>;
}
