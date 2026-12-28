// The panel of MIX (modules/mix.ts).
import { Grow, J, K, Outs, T } from '../controls';
import { CHANNELS } from '../../modules/mix';

/** The panel of MIX. */
export default function MixPanel() {
  return <>
    <div className="mixrows">{CHANNELS.map(i => <div key={i}><J p={'i' + i} /><K p={'l' + i} size="sm" /></div>)}</div>
    <div className="mixrows"><div><T p="poly" labels={['Mono', 'Poly']} /></div></div>
    <Grow />
    <div className="mixrows"><div><K p="master" size="sm" /><Outs cols={1}><J p="out" out /></Outs></div></div>
  </>;
}
