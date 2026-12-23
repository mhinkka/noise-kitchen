// The panel of VCF (modules/vcf.ts).
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../controls';

/** The panel of VCF. */
export default function VcfPanel() {
  return <>
    <Knobs cols={1}><K p="cutoff" size="lg" /></Knobs>
    <Knobs><K p="res" /><K p="drive" /></Knobs>
    <Knobs cols={3}><K p="cv" size="sm" /><K p="rescv" size="sm" /><K p="drivecv" size="sm" /></Knobs>
    <Grow />
    <PortRow>
      <Ins cols={4}><J p="in" /><J p="cutoff" /><J p="res" /><J p="drive" /></Ins>
      <Outs><J p="lpf" out /><J p="hpf" out /></Outs>
    </PortRow>
  </>;
}
