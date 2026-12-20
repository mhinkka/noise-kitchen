// The Libraries dialog (Libraries… in the Add module panel): on the left, make a library file from sub-patches in
// My sub-patches; on the right, install library files of either kind and manage the installed ones
// (installLibraries.tsx). Module libraries are made from a SCRIPT module's code editor instead.
import { useEffect, useState } from 'react';
import { MAX_LIBRARY_NAME, moduleCount, type LibrarySub } from '../core/subLibraryFile';
import { inEditor } from './codeEditor';
import { prepareDownloads } from './download';
import { download, InstallLibraries, libraryFileName, subLibraryText, type Note } from './installLibraries';
import { readSubs } from './subLibrary';

/**
 * The dialog. ctx is the audio context samples are decoded with; onChanged is called after a library
 * is installed or removed, with a message for the rack.
 */
export function LibrariesDialog({ ctx, onChanged, onClose }: { ctx: BaseAudioContext; onChanged(msg: string): void; onClose(): void }) {
  const [mine] = useState(readSubs);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(mine.map(s => s.name)));
  const [name, setName] = useState('My sub-patches');
  const [description, setDescription] = useState('');
  const [paste, setPaste] = useState('');
  const [made, setMade] = useState<Note>(null);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !inEditor(e.target)) onClose(); }; // in a code box, Esc is the editor's
    addEventListener('keydown', esc);
    prepareDownloads();
    return () => removeEventListener('keydown', esc);
  }, [onClose]);

  const picked = (): LibrarySub[] => mine.filter(s => chosen.has(s.name)).map(s => ({ name: s.name, module: s.module }));
  const toggle = (n: string) => setChosen(c => { const next = new Set(c); if (!next.delete(n)) next.add(n); return next; });
  const libName = name.trim().slice(0, MAX_LIBRARY_NAME);
  const text = () => subLibraryText(libName, description.trim(), picked());

  const exportMine = async () => download(libraryFileName(libName, 'subs'), await text(), setMade);
  const copyMine = async () => {
    const t = await text();
    try { await navigator.clipboard.writeText(t); setMade({ t: 'Library JSON copied to the clipboard.' }); }
    catch { setPaste(t); setMade({ t: 'Copying was blocked, so the JSON is in the paste box: select it and copy it yourself.', bad: true }); }
  };

  return (
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lib sublib" role="dialog" aria-modal="true" aria-labelledby="sublib-title">
        <header>
          <h2 id="sublib-title">Libraries</h2>
          <button className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="lib-grid">
          <section>
            <h3>Make a sub-patch library</h3>
            <p className="empty">Share your sub-patches, or move them to another browser, as one .json file. Samples they use go inside it. To make a module library, use Make it a module in a SCRIPT module's code editor.</p>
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
            <InstallLibraries ctx={ctx} paste={paste} setPaste={setPaste} onChanged={onChanged} />
          </section>
        </div>
      </div>
    </div>
  );
}
