// The Sub-patch libraries dialog: make a library file from sub-patches in My sub-patches, install
// library files (from a file or pasted text), and see, export or remove the libraries installed in
// this browser. The file format is in core/subLibraryFile.ts, the installed list in subLibraries.ts.
import { useEffect, useState } from 'react';
import { exportSamples, importSamples, isBuiltin } from '../audio/samples';
import { MAX_LIBRARY_NAME, moduleCount, readLibraryFile, samplesUsed, writeLibraryFile, type LibrarySub, type SubLibrary } from '../core/subLibraryFile';
import { prepareDownloads, saveFile } from './download';
import { install, readInstalled, uninstall, type InstalledLibrary } from './subLibraries';
import { readSubs } from './subLibrary';

type Note = { t: string; bad?: boolean } | null;

/** A file name for a library: its name in lower case with dashes, then .nk-lib.json. */
const fileName = (name: string) => (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sub-patches') + '.nk-lib.json';

/** The text of a library file, with the uploaded samples its sub-patches use embedded. */
async function libraryText(name: string, description: string, subs: LibrarySub[]) {
  const ids = samplesUsed(subs, isBuiltin);
  const samples = ids.length ? await exportSamples(ids) : undefined;
  return writeLibraryFile({ name, description, subs, samples });
}

/** Saves a library file, saying in note how it went. */
async function download(name: string, text: string, setNote: (n: Note) => void) {
  const fn = fileName(name);
  try { await saveFile(fn, text, 'application/json'); setNote({ t: `Exported ${fn}.` }); }
  catch { setNote({ t: 'The download was blocked or declined. Use Copy JSON and paste it into a file instead.', bad: true }); }
}

/** "3 sub-patches: DRUMS, BASS, LEAD". */
const contents = (subs: LibrarySub[]) => `${subs.length} sub-patch${subs.length === 1 ? '' : 'es'}${subs.length ? ': ' + subs.map(s => s.name).join(', ') : ''}`;

/**
 * The dialog. ctx is the audio context samples are decoded with; onChanged is called after a library
 * is installed or removed, with a message for the rack.
 */
export function SubLibraryDialog({ ctx, onChanged, onClose }: { ctx: BaseAudioContext; onChanged(msg: string): void; onClose(): void }) {
  const [mine] = useState(readSubs);
  const [installed, setInstalled] = useState<InstalledLibrary[]>(readInstalled);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(mine.map(s => s.name)));
  const [name, setName] = useState('My sub-patches');
  const [description, setDescription] = useState('');
  const [paste, setPaste] = useState('');
  const [pending, setPending] = useState<SubLibrary | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [made, setMade] = useState<Note>(null);
  const [got, setGot] = useState<Note>(null);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', esc);
    prepareDownloads();
    return () => removeEventListener('keydown', esc);
  }, [onClose]);

  const picked = (): LibrarySub[] => mine.filter(s => chosen.has(s.name)).map(s => ({ name: s.name, module: s.module }));
  const toggle = (n: string) => setChosen(c => { const next = new Set(c); if (!next.delete(n)) next.add(n); return next; });
  const libName = name.trim().slice(0, MAX_LIBRARY_NAME);

  const exportMine = async () => download(libName, await libraryText(libName, description.trim(), picked()), setMade);
  const copyMine = async () => {
    const text = await libraryText(libName, description.trim(), picked());
    try { await navigator.clipboard.writeText(text); setMade({ t: 'Library JSON copied to the clipboard.' }); }
    catch { setPaste(text); setMade({ t: 'Copying was blocked, so the JSON is in the Install box: select it and copy it yourself.', bad: true }); }
  };

  /** Reads a library file and shows what is in it, to install with one more click. */
  const read = (text: string) => {
    const lib = readLibraryFile(text);
    setPending(lib);
    setGot(lib ? null : { t: 'That is not a sub-patch library file this app understands.', bad: true });
    if (lib && !lib.subs.length) setGot({ t: 'This library holds no sub-patch this app can use.', bad: true });
  };
  const installPending = async () => {
    if (!pending) return;
    if (pending.samples) { setGot({ t: 'Loading samples…' }); await importSamples(ctx, pending.samples); }
    const r = install(pending);
    if (!r) { setGot({ t: 'This browser would not let the page store data, so the library could not be installed.', bad: true }); return; }
    setInstalled(readInstalled());
    const n = pending.subs.length;
    const msg = `${r.replaced ? 'Replaced' : 'Installed'} the library “${pending.name}”: its ${n} sub-patch${n === 1 ? ' is' : 'es are'} in the Add module menu.`;
    setGot({ t: msg });
    setPending(null);
    setPaste('');
    onChanged(msg);
  };
  const remove = (n: string) => {
    uninstall(n);
    setInstalled(readInstalled());
    setConfirmDel(null);
    onChanged(`Removed the library “${n}”. Modules from it already in the rack stay.`);
  };
  const replacing = pending && installed.some(l => l.name.toLowerCase() === pending.name.toLowerCase());

  return (
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lib sublib" role="dialog" aria-modal="true" aria-labelledby="sublib-title">
        <header>
          <h2 id="sublib-title">Sub-patch libraries</h2>
          <button className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="lib-grid">
          <section>
            <h3>Make a library file</h3>
            <p className="empty">Share your sub-patches, or move them to another browser, as one .json file. Samples they use go inside it.</p>
            {mine.length === 0
              ? <p className="empty">My sub-patches is empty. Right-click a sub-patch in the rack and choose <b>Save to My sub-patches</b> first.</p>
              : <>
                <label htmlFor="sublib-name" className="sub">Library name</label>
                <input id="sublib-name" value={name} maxLength={MAX_LIBRARY_NAME} onChange={e => setName(e.target.value)} autoComplete="off" />
                <label htmlFor="sublib-desc" className="sub">Description (optional)</label>
                <textarea id="sublib-desc" className="prose" rows={2} value={description} maxLength={400} onChange={e => setDescription(e.target.value)} />
                <h4>Sub-patches to include</h4>
                <ul className="sublib-pick">
                  {mine.map(s => (
                    <li key={s.name}><label>
                      <input type="checkbox" checked={chosen.has(s.name)} onChange={() => toggle(s.name)} />
                      <b>{s.name}</b> <span>{moduleCount(s.module)}</span>
                    </label></li>
                  ))}
                </ul>
                <div className="filebtns">
                  <button className="primary" disabled={!chosen.size || !libName} onClick={exportMine}>Export file</button>
                  <button disabled={!chosen.size || !libName} onClick={copyMine}>Copy JSON</button>
                </div>
              </>}
            {made && <p className={'note' + (made.bad ? ' bad' : '')} role="status">{made.t}</p>}
          </section>
          <section>
            <h3>Install a library</h3>
            <div className="filebtns">
              <label className="filepick">Import file
                <input type="file" accept=".json,application/json" onChange={async e => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) read(await f.text());
                }} />
              </label>
            </div>
            <label htmlFor="sublib-paste" className="sub">Or paste library JSON</label>
            <textarea id="sublib-paste" rows={3} value={paste} onChange={e => setPaste(e.target.value)} spellCheck={false} />
            <button disabled={!paste.trim()} onClick={() => read(paste)}>Read pasted JSON</button>
            {pending && pending.subs.length > 0 && (
              <div className="sublib-found">
                <b>{pending.name}</b>
                {pending.description && <span>{pending.description}</span>}
                <span>{contents(pending.subs)}</span>
                <button className="primary" onClick={installPending}>{replacing ? 'Replace the installed one' : 'Install'}</button>
              </div>
            )}
            {got && <p className={'note' + (got.bad ? ' bad' : '')} role="status">{got.t}</p>}
            <h3>Installed in this browser</h3>
            {installed.length === 0 && <p className="empty">No library installed yet. Installed libraries show in the Add module menu under their own names.</p>}
            <ul className="saved">
              {installed.map(l => (
                <li key={l.name}>
                  <div><b>{l.name}</b><span title={l.description}>{contents(l.subs)}</span></div>
                  <button onClick={async () => download(l.name, await libraryText(l.name, l.description, l.subs), setGot)} aria-label={`Export ${l.name}`}>Export</button>
                  {confirmDel === l.name
                    ? <button className="danger" onClick={() => remove(l.name)}>Remove for good</button>
                    : <button onClick={() => setConfirmDel(l.name)} aria-label={`Remove ${l.name}`}>Remove</button>}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
