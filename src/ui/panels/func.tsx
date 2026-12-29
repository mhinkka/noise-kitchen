// The panel of FUNC (modules/func.ts).
import { useVoices } from '../context';
import { Grow, Ins, J, K, Led, Outs, PortRow, T } from '../controls';
import { type FuncAudio, CHANNELS } from '../../modules/func';

/** The panel of FUNC. */
export default function FuncPanel() {
  const voices = useVoices<FuncAudio>();
  return <>
    {CHANNELS.map(c => (
      <div key={c} className="funcch">
        <span className="utiln">{c}</span>
        <K p={'rise' + c} size="sm" /><K p={'fall' + c} size="sm" /><K p={'curve' + c} size="sm" />
        <Led color="var(--caution)" get={() => Math.max(0, ...voices().map(v => v.level(c)))} />
        <T p={'cycle' + c} />
      </div>
    ))}
    <Grow />
    {CHANNELS.map(c => (
      <PortRow key={c}>
        <Ins cols={3}><J p={'in' + c} /><J p={'trig' + c} /><J p={'time' + c} /></Ins>
        <Outs cols={2}><J p={'out' + c} out /><J p={'eoc' + c} out /></Outs>
      </PortRow>
    ))}
  </>;
}
