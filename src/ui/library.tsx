import { useEffect, useRef, useState } from 'react';
import { sanitize } from '../core/patch';
import type { Patch } from '../core/types';
import { exportSamples, importSamples, isBuiltin } from '../audio/samples';
import { CodeEditor, inEditor } from './codeEditor';
import { prepareDownloads, saveFile } from './download';

/** An instrument saved in this browser. */
export interface Saved { name: string; saved: string; patch: Patch }
const LIB_KEY = 'modsynth.library.v1';
const FORMAT = 'modsynth-instrument';

/** The instruments saved in this browser, skipping any that are damaged. */
export function readLibrary(): Saved[] {
  try {
    const raw = JSON.parse(localStorage.getItem(LIB_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.flatMap(x => {
      const patch = sanitize(x?.patch);
      return patch && typeof x.name === 'string' ? [{ name: x.name, saved: String(x.saved ?? ''), patch }] : [];
    });
  } catch { return []; }
}
function writeLibrary(lib: Saved[]) {
  try { localStorage.setItem(LIB_KEY, JSON.stringify(lib)); return true; } catch { return false; }
}

/** Saves an instrument in this browser, replacing one of the same name; false if storage is unavailable. */
export function saveToLibrary(name: string, patch: Patch) {
  const n = name.trim().slice(0, 60);
  const lib = readLibrary().filter(x => x.name.toLowerCase() !== n.toLowerCase());
  return writeLibrary([{ name: n, saved: new Date().toISOString(), patch }, ...lib]);
}

/** Instrument file text. Uploaded samples the patch uses are embedded as base64, so the file is self-contained. */
export async function toFile(name: string, patch: Patch) {
  const ids = [...new Set(patch.modules.map(m => m.sample).filter((id): id is string => !!id && !isBuiltin(id)))];
  const samples = await exportSamples(ids);
  return JSON.stringify({ format: FORMAT, version: 2, name, patch, ...(ids.length ? { samples } : {}) }, null, 1);
}

/** Accepts an exported instrument file, or a bare patch. */
export function fromFile(text: string): { name: string; patch: Patch; samples?: unknown } | null {
  try {
    const x = JSON.parse(text);
    const patch = sanitize(x?.format === FORMAT ? x.patch : x);
    if (!patch || !patch.modules.length) return null;
    return { name: typeof x?.name === 'string' && x.name.trim() ? x.name.trim().slice(0, 60) : 'Imported instrument', patch, samples: x?.samples };
  } catch { return null; }
}

const fileName = (n: string) => (n.trim().replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-').toLowerCase() || 'instrument') + '.json';
const when = (iso: string) => {
  const d = new Date(iso);
  return isNaN(+d) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
};

/** The Instruments dialog: saving under a name, the instruments saved in this browser, and file import and export. */
export function Library({ ctx, name, patch, onLoad, onSaved, onClose }: {
  ctx: BaseAudioContext; name: string; patch: Patch; onLoad(p: Patch, name: string): void; onSaved(name: string): void; onClose(): void;
}) {
  const [lib, setLib] = useState<Saved[]>(readLibrary);
  const [saveName, setSaveName] = useState(name);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [paste, setPaste] = useState('');
  const [note, setNote] = useState<{ t: string; bad?: boolean } | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameInput.current?.focus();
    nameInput.current?.select();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !inEditor(e.target)) onClose(); }; // in a code box, Esc is the editor's
    addEventListener('keydown', esc);
    prepareDownloads();
    return () => removeEventListener('keydown', esc);
  }, [onClose]);

  const exists = lib.some(x => x.name.toLowerCase() === saveName.trim().toLowerCase());
  const save = () => {
    const n = saveName.trim().slice(0, 60);
    if (!n) return;
    const next = [{ name: n, saved: new Date().toISOString(), patch }, ...lib.filter(x => x.name.toLowerCase() !== n.toLowerCase())];
    if (writeLibrary(next)) {
      setLib(next);
      onSaved(n);
      setNote({ t: `Saved “${n}” in this browser.` });
    } else setNote({ t: 'This browser would not let the page store data. Use Export file instead.', bad: true });
  };
  const del = (n: string) => {
    const next = lib.filter(x => x.name !== n);
    writeLibrary(next);
    setLib(next);
    setConfirmDel(null);
  };
  const exportFile = async () => {
    const text = await toFile(name, patch), fn = fileName(name);
    try {
      await saveFile(fn, text, 'application/json');
      setNote({ t: `Exported ${fn}.` });
    } catch {
      setNote({ t: 'The download was blocked or declined. Use Copy JSON and paste it into a file instead.', bad: true });
    }
  };
  const copy = async () => {
    const text = await toFile(name, patch);
    try { await navigator.clipboard.writeText(text); setNote({ t: 'Instrument JSON copied to the clipboard.' }); }
    catch { setPaste(text); setNote({ t: 'Copying was blocked, so the JSON is in the box below: select it and copy it yourself.', bad: true }); }
  };
  const importText = async (text: string) => {
    const r = fromFile(text);
    if (!r) { setNote({ t: 'That is not an instrument file this rack understands.', bad: true }); return; }
    if (r.samples) { setNote({ t: 'Loading samples…' }); await importSamples(ctx, r.samples); }
    onLoad(r.patch, r.name);
    onClose();
  };

  return (
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lib" role="dialog" aria-modal="true" aria-labelledby="lib-title">
        <header>
          <h2 id="lib-title">Instruments</h2>
          <button className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="lib-grid">
          <section>
            <h3>Save the current rack</h3>
            <form className="saveform" onSubmit={e => { e.preventDefault(); save(); }}>
              <label htmlFor="inst-name">Name</label>
              <div>
                <input id="inst-name" ref={nameInput} value={saveName} maxLength={60} onChange={e => setSaveName(e.target.value)} autoComplete="off" />
                <button type="submit" className="primary" disabled={!saveName.trim()}>{exists ? 'Replace' : 'Save'}</button>
              </div>
            </form>
            {note && <p className={'note' + (note.bad ? ' bad' : '')} role="status">{note.t}</p>}
            <h3>Saved in this browser</h3>
            {lib.length === 0 && <p className="empty">Nothing saved yet. Instruments you save appear here, in this browser only.</p>}
            <ul className="saved">
              {lib.map(s => (
                <li key={s.name}>
                  <div><b>{s.name}</b><span>{when(s.saved)} · {s.patch.modules.length} modules</span></div>
                  <button onClick={() => { onLoad(s.patch, s.name); onClose(); }}>Load</button>
                  {confirmDel === s.name
                    ? <button className="danger" onClick={() => del(s.name)}>Delete for good</button>
                    : <button onClick={() => setConfirmDel(s.name)} aria-label={`Delete ${s.name}`}>Delete</button>}
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h3>Files</h3>
            <p className="empty">Share an instrument, or keep it outside this browser, as a .json file. Samples you loaded go inside the file.</p>
            <div className="filebtns">
              <button onClick={exportFile}>Export file</button>
              <button onClick={copy}>Copy JSON</button>
              <label className="filepick">Import file
                <input type="file" accept=".json,application/json" onChange={async e => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) importText(await f.text());
                }} />
              </label>
            </div>
            <p className="sub">Or paste instrument JSON</p>
            <CodeEditor className="json-box" language="json" label="Instrument JSON" value={paste} onChange={setPaste}
              placeholder="Paste instrument JSON here" />
            <button disabled={!paste.trim()} onClick={() => importText(paste)}>Load pasted JSON</button>
          </section>
        </div>
      </div>
    </div>
  );
}
