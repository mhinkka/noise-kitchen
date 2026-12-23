// The panel of ARP (modules/arp.ts).
import { useAudio } from '../context';
import { Grow, Ins, J, K, Knobs, LabeledLed, Outs, PortRow, T } from '../controls';
import { TempoK } from '../tempoKnob';
import type { ArpAudio } from '../../modules/arp';

/** The panel of ARP. */
export default function ArpPanel() {
  const audio = useAudio<ArpAudio>();
  return <>
    <Knobs cols={2}><K p="mode" /><K p="rate" /></Knobs>
    <Knobs cols={3}><K p="oct" size="sm" /><K p="len" size="sm" /><TempoK size="sm" clock="clk" /></Knobs>
    <Knobs cols={2}><T p="hold" /><LabeledLed label="Gate" get={() => (audio()?.gateOpen() ? 1 : 0)} /></Knobs>
    <Grow />
    <PortRow><Ins cols={2}><J p="pv" /><J p="pg" /><J p="clk" /><J p="reset" /></Ins><Outs cols={1}><J p="voct" out /><J p="gate" out /></Outs></PortRow>
  </>;
}
