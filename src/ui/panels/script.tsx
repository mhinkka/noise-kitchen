// The panel of SCRIPT (modules/script.ts).
import { useState } from 'react';
import type { ScriptedAudio } from '../../audio/ScriptedAudio';
import { STARTER_SCRIPT } from '../../core/scriptCode';
import { useAudio, usePanel } from '../context';
import { Grow, Ins, J, K, Knobs, Outs } from '../controls';
import type { ScriptJacks } from '../../core/scriptModules';
import { ScriptEditor } from '../scriptEditor';
import { ScriptStatus } from './scripted';
import { IN_IDS, OUT_IDS, JACKS } from '../../modules/script';

/** The first comment line of the code, shown on the panel as what the script does. */
export function scriptTitle(code: string | undefined) {
  const line = (code ?? STARTER_SCRIPT).split('\n').map(l => l.trim()).find(l => l.startsWith('//'));
  return line ? line.replace(/^\/\/\s*/, '').slice(0, 80) : 'Your script';
}

/** The panel of SCRIPT. */
export default function ScriptPanel() {
  const { mod, a } = usePanel();
  const audio = useAudio<ScriptedAudio>();
  const [jacks, setJacks] = useState<ScriptJacks | null>(null);
  const code = mod.code ?? STARTER_SCRIPT;
  /** Opens the editor, noting which jacks have cables now, for "Make it a module": with none patched, it keeps them all. */
  const edit = () => {
    const last = (ids: string[], out: boolean) => ids.reduce((n, id, i) => (a.cableColor(mod.id, id, out) ? i + 1 : n), 0);
    const inputs = last(IN_IDS, false), outputs = last(OUT_IDS, true), none = !inputs && !outputs;
    setJacks({ inputs: none ? JACKS : inputs, outputs: none ? JACKS : outputs, knobs: { ...mod.params } });
  };
  return <>
    <p className="script-title" title={scriptTitle(code)}>{scriptTitle(code)}</p>
    <div className="tgs tgs2">
      <button className="tg" data-tip-title="Edit code" data-tip="Opens the code editor, with examples and a short guide." onClick={edit}>Edit code…</button>
      <button className="tg" data-tip-title="Reset" data-tip="Asks the code to clear its state: calls its reset() method." onClick={() => audio()?.reset()}>Reset</button>
    </div>
    <ScriptStatus />
    <Knobs cols={4}><K p="a" /><K p="b" /><K p="c" /><K p="d" /></Knobs>
    <Grow />
    <Ins cols={4}>{IN_IDS.map(id => <J key={id} p={id} />)}</Ins>
    <Outs cols={4}>{OUT_IDS.map(id => <J key={id} p={id} out />)}</Outs>
    {jacks && <ScriptEditor code={code} jacks={jacks} title={mod.name ?? ''} onClose={() => setJacks(null)}
      onRun={c => a.setCode(mod.id, c)} onRename={n => a.setName(mod.id, n)} onMade={msg => a.libraryChanged(msg)} />}
  </>;
}
