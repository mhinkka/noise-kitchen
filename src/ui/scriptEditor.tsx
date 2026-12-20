// The SCRIPT module's code editor: a dialog with the code, an Examples list, a syntax check as you
// type, a short guide to the API, and "Make it a module", which installs the code as a module of its
// own (with SCRIPT's knobs and the jacks it uses) or exports it as a module library file.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LIMITS, writeModuleLibraryFile, type LibraryModule } from '../core/moduleLibraryFile';
import { syntaxError } from '../core/scriptCode';
import { MAX_NAME, moduleName } from '../core/subpatch';
import { SCRIPT_EXAMPLES } from '../scriptExamples';
import { prepareDownloads, saveFile } from './download';
import { CodeEditor, inEditor } from './codeEditor';
import { addModule } from './moduleLibraries';

type Note = { t: string; bad?: boolean } | null;

/** What "Make it a module" needs to know about the SCRIPT module. */
export interface ScriptJacks {
  /** How many of In 1–4 and Out 1–4 the module keeps: up to the last one with a cable, so the code's ins[i] and outs[i] still match. */
  inputs: number;
  outputs: number;
  /** SCRIPT's knob values now, to become the new module's defaults. */
  knobs: Record<string, number>;
}

/** The module entry made from a script: knobs A–D as 0–1 percentages, and the jacks kept. */
export function moduleFromScript(code: string, name: string, full: string, jacks: ScriptJacks): LibraryModule {
  const id = name.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^[0-9]+/, '').slice(0, 16) || 'script';
  const ports = (n: number, prefix: 'in' | 'out', label: string) =>
    Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i + 1}`, label: `${label} ${i + 1}`, kind: 'audio' as const }));
  return {
    id, name: name.toUpperCase().slice(0, LIMITS.name), full: full || name,
    params: ['a', 'b', 'c', 'd'].map(k => ({ id: k, label: k.toUpperCase(), min: 0, max: 1, def: jacks.knobs[k] ?? 0.5, unit: '%' as const })),
    inputs: ports(jacks.inputs, 'in', 'In'), outputs: ports(Math.max(1, jacks.outputs), 'out', 'Out'),
    doc: { purpose: full || 'A module made from a SCRIPT.', about: full || 'Made from a SCRIPT module.', params: {}, inputs: {}, outputs: {}, usage: [] },
    code,
  };
}

/**
 * The dialog. onRun gets code to run (it has no syntax error); onMade is told when the code was
 * installed as a module; jacks describes the SCRIPT module for "Make it a module". title is the
 * module's own name ('' for none), changed through onRename when the name box is left or the dialog
 * closes, so a rename is one undo step.
 */
export function ScriptEditor({ code: start, jacks, title, onRun, onRename, onMade, onClose }: {
  code: string; jacks: ScriptJacks; title: string; onRun(code: string): void; onRename(name: string): void; onMade(msg: string): void; onClose(): void;
}) {
  const [code, setCode] = useState(start);
  const [ran, setRan] = useState(start);
  const [modName, setModName] = useState(title);
  const [name, setName] = useState(title);
  // The name as last given to onRename, and the one typed, for saving a change once when the box is left or the dialog closes
  const saved = useRef(title), typed = useRef(title), rename = useRef(onRename);
  useEffect(() => { rename.current = onRename; });
  const saveName = () => { const n = moduleName(typed.current); if (n !== saved.current) { saved.current = n; rename.current(n); } };
  useEffect(() => saveName, []); // once, as the dialog closes
  const [full, setFull] = useState('');
  const [library, setLibrary] = useState('My modules');
  const [note, setNote] = useState<Note>(null);
  const error = syntaxError(code);

  useEffect(() => {
    // Inside the code, Esc belongs to the editor (closing its search, or letting Tab move on)
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !inEditor(e.target)) onClose(); };
    addEventListener('keydown', esc);
    prepareDownloads();
    return () => removeEventListener('keydown', esc);
  }, [onClose]);

  const run = () => { if (!error) { onRun(code); setRan(code); } };

  const made = () => moduleFromScript(code, name.trim(), full.trim(), jacks);
  const install = () => {
    const m = made(), type = addModule(library.trim() || 'My modules', m);
    if (!type) { setNote({ t: 'This browser would not let the page store data. Use Export file instead.', bad: true }); return; }
    const msg = `Installed ${m.name} in the library “${library.trim() || 'My modules'}”: it is in the Add module panel.`;
    setNote({ t: msg });
    onMade(msg);
  };
  const exportFile = async () => {
    const m = made(), lib = library.trim() || 'My modules';
    const fn = `${m.id}.nk-modules.json`;
    try {
      await saveFile(fn, writeModuleLibraryFile({ name: lib, description: '', modules: [m] }), 'application/json');
      setNote({ t: `Exported ${fn}. Install it from Libraries… in the Add module panel.` });
    } catch { setNote({ t: 'The download was blocked or declined.', bad: true }); }
  };

  return createPortal(
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lib script-ed" role="dialog" aria-modal="true" aria-labelledby="script-title">
        <header>
          <h2 id="script-title">{modName || 'SCRIPT'} code</h2>
          <button className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="script-body">
          <div className="script-bar">
            <label htmlFor="script-name" className="sub">Name</label>
            <input id="script-name" className="script-name" value={modName} maxLength={MAX_NAME} placeholder="SCRIPT"
              data-tip-title="Module name" data-tip="Shown on the module's panel and in its menu. Empty puts back SCRIPT."
              onChange={e => { const n = e.target.value.toUpperCase(); setModName(n); typed.current = n; }}
              onBlur={saveName}
              onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
            <label htmlFor="script-ex" className="sub">Examples</label>
            <select id="script-ex" value="" onChange={e => { const ex = SCRIPT_EXAMPLES[Number(e.target.value)]; if (ex) setCode(ex.code); }}>
              <option value="">Replace the code with an example…</option>
              {SCRIPT_EXAMPLES.map((ex, i) => <option key={ex.name} value={i}>{ex.name}</option>)}
            </select>
          </div>
          <CodeEditor className="script-code" language="javascript" label="Code" value={code} onChange={setCode} onRun={run} autoFocus />
          <p className={'note' + (error ? ' bad' : '')} role="status">
            {error ? `Not runnable yet: ${error}` : code === ran ? 'This is the code running now.' : 'Looks fine. Run it to hear it (Ctrl+Enter).'}
          </p>
          <div className="filebtns">
            <button className="primary" disabled={!!error} onClick={() => { run(); onClose(); }}>Run and close</button>
            <button disabled={!!error || code === ran} onClick={run}>Run</button>
            <button onClick={onClose}>{code === ran ? 'Close' : 'Close without running'}</button>
          </div>
          <details className="script-help">
            <summary>How to write a script</summary>
            <p>The code is a JavaScript class. <code>process(ins, outs, knobs)</code> runs for every block of 128 samples:</p>
            <ul>
              <li><code>ins[0]</code>…<code>ins[3]</code> are In 1–4 and <code>outs[0]</code>…<code>outs[3]</code> are Out 1–4: arrays of samples in volts. Write every sample of the outputs you use.</li>
              <li>Audio is about ±5 V, pitch is 1 V per octave with 0 V at C4 (261.63 Hz), and gates are 0 or 10 V (high from 1 V).</li>
              <li><code>knobs.a</code>…<code>knobs.d</code> are the knobs, 0 to 1.</li>
              <li>The constructor gets the sample rate. Keep state on <code>this</code>. An optional <code>reset()</code> clears it.</li>
              <li>The code runs in the audio thread, not on the page: it cannot reach the page, your saved data or the network. Outputs are limited to ±12 V. An error stops the module and shows on its panel.</li>
              <li>Keep it quick: avoid making arrays or objects inside <code>process</code>, and never loop forever: that stops the sound, and in some browsers the whole tab, until the app is opened again with the scripts bypassed.</li>
            </ul>
          </details>
          <details className="script-help">
            <summary>Make it a module</summary>
            <p>Installs this code as a module of its own in the Add module panel, with knobs A–D (at their settings now) and In and Out jacks up to the last one patched now (all four of each when none is patched). Export it to share it.</p>
            <div className="script-make">
              <label>Name <input value={name} maxLength={LIMITS.name} placeholder="FUZZ" onChange={e => setName(e.target.value)} /></label>
              <label>Full name <input value={full} maxLength={LIMITS.full} placeholder="Fuzz pedal" onChange={e => setFull(e.target.value)} /></label>
              <label>Library <input value={library} maxLength={40} onChange={e => setLibrary(e.target.value)} /></label>
            </div>
            <div className="filebtns">
              <button disabled={!!error || !name.trim()} onClick={install}>Install here</button>
              <button disabled={!!error || !name.trim()} onClick={exportFile}>Export file</button>
            </div>
          </details>
          {note && <p className={'note' + (note.bad ? ' bad' : '')} role="status">{note.t}</p>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
