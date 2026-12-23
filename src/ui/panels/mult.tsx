// The panel of MULT (modules/mult.ts).
import { Grow, Ins, J, Outs, PortRow } from '../controls';
import { SECTIONS, OUTS } from '../../modules/mult';

/** The panel of MULT. */
export default function MultPanel() {
  return <>
    <Grow />
    {SECTIONS.map(s => (
      <div key={s} className="multsec">
        <PortRow><Ins cols={1}><J p={'in' + s} /></Ins><Outs cols={2}>{OUTS.map(o => <J key={o} p={s + o} out />)}</Outs></PortRow>
      </div>
    ))}
  </>;
}
