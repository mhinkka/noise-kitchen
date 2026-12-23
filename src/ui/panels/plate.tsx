// The panel of PLATE (modules/plate.ts).
import { useAudio } from '../context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow, T } from '../controls';
import type { PlateAudio } from '../../modules/plate';

/** The panel of PLATE. */
export default function PlatePanel() {
  const audio = useAudio<PlateAudio>();
  return <>
    <Knobs cols={4}><K p="dry" /><K p="wet" /><K p="size" /><K p="decay" /></Knobs>
    <Knobs cols={4}><K p="predelay" size="sm" /><K p="diffusion" size="sm" /><K p="inlow" size="sm" /><K p="inhigh" size="sm" /></Knobs>
    <Knobs cols={5}><K p="vlow" size="sm" /><K p="vhigh" size="sm" /><K p="mspeed" size="sm" /><K p="mdepth" size="sm" /><K p="mshape" size="sm" /></Knobs>
    <div className="tgs tgs3">
      <T p="freeze" />
      <T p="diffin" labels={['Diffuse off', 'Diffuse']} />
      <button className="tg" data-tip-title="Clear" data-tip="Empties the reverb at once, cutting off the tail." onClick={() => audio()?.clear()}>Clear</button>
    </div>
    <Grow />
    <PortRow>
      <Ins cols={5}><J p="l" /><J p="r" /><J p="size" /><J p="decay" /><J p="freeze" /></Ins>
      <Outs><J p="l" out /><J p="r" out /></Outs>
    </PortRow>
  </>;
}
