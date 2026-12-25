// The panel of KICK, SNARE and HAT (modules/drums.ts).
import { useAudio } from '../context';
import { Grow, Ins, J, K, Knobs, Led, Outs, PortRow } from '../controls';
import type { DrumAudio } from '../../modules/drums';

// ── Panels and specs ────────────────────────────────────────────────────

/** The panel of KICK, SNARE and HAT. */
export default function DrumPanel() {
  const audio = useAudio<DrumAudio>();
  return <>
    <Knobs cols={1}><K p="tune" /></Knobs>
    <Knobs cols={2}><K p="decay" size="sm" /><K p="snap" size="sm" /></Knobs>
    <Grow />
    <div className="drumhit"><Led get={() => audio()?.flash() ?? 0} color="var(--solo)" /></div>
    <PortRow><Ins cols={2}><J p="trig" /><J p="tune" /></Ins></PortRow>
    <PortRow><Outs cols={1}><J p="out" out /></Outs></PortRow>
  </>;
}
