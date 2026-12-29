// The jacks of SPLIT and MERGE: a thick one beside those of its single voices, once for voltages and once for gates.
import { Ins, J, Outs, PortRow } from '../controls';
import { EACH_VOICE } from '../../core/voiceCount';

/** Both rows. joined: the thick jacks are the outputs, as on MERGE; volts: the id of the thick one for voltages. */
export function VoiceJacks({ volts, joined }: { volts: string; joined?: boolean }) {
  const Thick = joined ? Outs : Ins, Thin = joined ? Ins : Outs;
  return <>
    {[{ thick: volts, each: 'v' }, { thick: 'gate', each: 'g' }].map(({ thick, each }) => {
      const one = <Thick key="thick" cols={1}><J p={thick} out={joined} /></Thick>;
      const all = <Thin key="thin" cols={4}>{EACH_VOICE.map(v => <J key={v} p={each + v} out={!joined} />)}</Thin>;
      return <div key={thick} className="multsec"><PortRow>{joined ? [all, one] : [one, all]}</PortRow></div>;
    })}
  </>;
}
