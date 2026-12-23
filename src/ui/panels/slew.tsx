// The panel of SLEW (modules/slew.ts).
import { Grow, Ins, J, K, Outs, PortRow, T } from '../controls';
import { CHANNELS } from '../../modules/slew';

/** The panel of SLEW. */
export default function SlewPanel() {
  return <>
    {CHANNELS.map(c => (
      <div key={c} className="slewch">
        <span className="utiln">{c}</span>
        <K p={'rise' + c} size="sm" /><K p={'fall' + c} size="sm" />
        <T p={'shape' + c} labels={['Lin', 'Exp']} />
      </div>
    ))}
    <Grow />
    {CHANNELS.map(c => <PortRow key={c}><Ins cols={1}><J p={'in' + c} /></Ins><Outs cols={1}><J p={'out' + c} out /></Outs></PortRow>)}
  </>;
}
