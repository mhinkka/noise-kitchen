// Modules from module libraries: a ModuleSpec made from a library entry (core/moduleLibraryFile.ts),
// with a panel laid out from its knobs and jacks, and the status line SCRIPT shares.
import { useRef } from 'react';
import { scriptedClass, type ScriptedAudio } from '../audio/ScriptedAudio';
import { libraryDef, libraryDoc, type LibraryModule } from '../core/moduleLibraryFile';
import type { ModuleSpec } from '../core/types';
import { useAudio, usePanel } from '../ui/context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../ui/controls';
import { useRaf } from '../ui/hooks';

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
function ScriptedPanel() {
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

/** The playable module of a library entry, ready to register (see modules/index.ts registerModule). */
export function scriptedSpec(library: string, m: LibraryModule): ModuleSpec {
  const def = libraryDef(library, m);
  return { def, doc: libraryDoc(library, m), audio: scriptedClass(def, m.code), Panel: ScriptedPanel };
}
