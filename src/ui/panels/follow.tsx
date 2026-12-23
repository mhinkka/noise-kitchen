// The panel of FOLLOW (modules/follow.ts).
import { useAudio } from '../context';
import { Grow, Ins, J, K, Knobs, LabeledLed, Outs, PortRow } from '../controls';
import type { FollowAudio } from '../../modules/follow';

/** The panel of FOLLOW. */
export default function FollowPanel() {
  const audio = useAudio<FollowAudio>();
  return <>
    <Knobs><K p="gain" /><K p="thresh" /><K p="att" size="sm" /><K p="rel" size="sm" /></Knobs>
    <div className="ledrow">
      <LabeledLed label="Env" get={() => audio()?.level(0) ?? 0} row />
      <LabeledLed label="Gate" get={() => audio()?.level(1) ?? 0} row />
    </div>
    <Grow />
    <PortRow><Ins cols={1}><J p="in" /></Ins><Outs cols={1}><J p="env" out /></Outs></PortRow>
    <Outs><J p="inv" out /><J p="gate" out /></Outs>
  </>;
}
