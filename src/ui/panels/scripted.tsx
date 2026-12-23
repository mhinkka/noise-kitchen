// The panel of modules from module libraries (modules/scripted.ts), laid out from their knobs and jacks, and
// the status line SCRIPT shares.
import { useRef } from 'react';
import type { ScriptedAudio } from '../../audio/ScriptedAudio';
import { useAudio, usePanel } from '../context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../controls';
import { useRaf } from '../hooks';

/** The text a status line shows: nothing while the code runs, otherwise why it does not. */
function statusText(m: ScriptedAudio | undefined) {
  const s = m?.status;
  if (!s || s.state === 'running') return '';
  return s.state === 'loading' ? 'Starting…' : `Error: ${s.error}`;
}

/** One line saying whether the module's code runs, or its error. Empty while all is well. */
export function ScriptStatus() {
  const audio = useAudio<ScriptedAudio>();
  const text = useRef<HTMLParagraphElement>(null);
  useRaf(() => {
    const t = statusText(audio()), el = text.current;
    if (!el || el.textContent === t) return;
    el.textContent = t;
    el.classList.toggle('bad', t.startsWith('Error'));
    el.title = t;
  }, true);
  return <p className="hint script-status" ref={text} role="status" />;
}

/** Splits a list into rows of at most n. */
const rows = <T,>(list: T[], n: number) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

/** A library module's panel: its knobs four to a row, its status, then its jacks. */
export default function ScriptedPanel() {
  const { spec: { def } } = usePanel();
  const size = def.params.length > 4 ? 'sm' : 'md';
  const together = def.inputs.length + def.outputs.length <= 4;
  return <>
    {rows(def.params, 4).map((r, i) => (
      <Knobs key={i} cols={Math.max(2, r.length)}>{r.map(p => <K key={p.id} p={p.id} size={size} />)}</Knobs>
    ))}
    <ScriptStatus />
    <Grow />
    {together
      ? <PortRow>
        {def.inputs.length > 0 && <Ins cols={def.inputs.length}>{def.inputs.map(p => <J key={p.id} p={p.id} />)}</Ins>}
        <Outs cols={def.outputs.length}>{def.outputs.map(p => <J key={p.id} p={p.id} out />)}</Outs>
      </PortRow>
      : <>
        {def.inputs.length > 0 && <Ins cols={Math.min(4, def.inputs.length)}>{def.inputs.map(p => <J key={p.id} p={p.id} />)}</Ins>}
        <Outs cols={Math.min(4, def.outputs.length)}>{def.outputs.map(p => <J key={p.id} p={p.id} out />)}</Outs>
      </>}
  </>;
}
