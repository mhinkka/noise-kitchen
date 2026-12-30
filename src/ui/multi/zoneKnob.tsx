// A small knob for a value that is no parameter of its module, such as the volume of one of MULTI's samples or of a drum of KIT. It has the box for typing a value too.
import { useMemo, useState } from 'react';
import { pitchName } from '../../core/scales';
import type { ParamDef } from '../../core/types';
import { usePanel } from '../context';
import { Knob, KnobEditor } from '../controls';

/** The knob. undo: the label of the step that turning it makes; tip: what it does; pitch: for a knob in semitones, the note heard at 0, as MIDI counts: the note it comes to is shown over the knob, and one can be typed. */
export function ZoneKnob({ pd, value, tip, undo, pitch, onChange }: { pd: ParamDef; value: number; tip: string; undo: string; pitch?: number; onChange(v: number): void }) {
  const { spec, a } = usePanel(), [at, setAt] = useState<DOMRect | null>(null), begin = () => a.begin(undo);
  const shown = useMemo(() => (pitch === undefined ? pd : { ...pd, fmt: (v: number) => `${pd.fmt?.(v) ?? v} · ${pitchName(Math.round(pitch + v))}` }), [pd, pitch]);
  return <>
    <Knob pd={shown} value={value} size="sm" color={spec.def.color} tip={tip} onBegin={begin} onChange={onChange} onEdit={setAt} />
    {at && <KnobEditor at={at} pitch={pitch} pd={pd} value={value} title={pd.label} onSet={v => { begin(); onChange(v); }} onClose={() => setAt(null)} />}
  </>;
}
