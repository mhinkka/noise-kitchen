// A small knob for a value that is no parameter of its module, such as the volume of one of MULTI's samples. It has the box for typing a value too.
import { useState } from 'react';
import type { ParamDef } from '../../core/types';
import { usePanel } from '../context';
import { Knob, KnobEditor } from '../controls';

/** The knob. undo: the label of the step that turning it makes; tip: what it does. */
export function ZoneKnob({ pd, value, tip, undo, onChange }: { pd: ParamDef; value: number; tip: string; undo: string; onChange(v: number): void }) {
  const { spec, a } = usePanel(), [at, setAt] = useState<DOMRect | null>(null), begin = () => a.begin(undo);
  return <>
    <Knob pd={pd} value={value} size="sm" color={spec.def.color} tip={tip} onBegin={begin} onChange={onChange} onEdit={setAt} />
    {at && <KnobEditor at={at} pd={pd} value={value} title={pd.label} onSet={v => { begin(); onChange(v); }} onClose={() => setAt(null)} />}
  </>;
}
