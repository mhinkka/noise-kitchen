// The Libraries dialog (Libraries… in the Add module panel): on the left, make a library file from one's own
// sub-patches, saved SCRIPT modules and installed modules (libraryContents.tsx); on the right, install library files of either kind and manage the installed ones
// (installLibraries.tsx).
import { useEffect, useState } from 'react';
import { MAX_LIBRARY_NAME } from '../core/subLibraryFile';
import { inEditor } from './codeEditor';
import { prepareDownloads } from './download';
import { download, InstallLibraries, libraryFileName, type Note } from './installLibraries';
import { libraryChoices, LibraryPick, libraryText } from './libraryContents';

/**
 * The dialog. ctx is the audio context samples are decoded with; onChanged is called after a library
 * is installed or removed, with a message for the rack.
 */
export function LibrariesDialog({ ctx, onChanged, onClose }: { ctx: BaseAudioContext; onChanged(msg: string): void; onClose(): void }) {
  const [groups] = useState(libraryChoices);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(groups.flatMap(g => (g.chosen ? g.items.filter(c => !c.broken).map(c => c.key) : []))));
  const [name, setName] = useState('My library');
  const [description, setDescription] = useState('');
  const [paste, setPaste] = useState('');
  const [made, setMade] = useState<Note>(null);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !inEditor(e.target)) onClose(); }; // in a code box, Esc is the editor's
    addEventListener('keydown', esc);
    prepareDownloads();
    return () => removeEventListener('keydown', esc);
  }, [onClose]);

  const toggle = (n: string) => setChosen(c => { const next = new Set(c); if (!next.delete(n)) next.add(n); return next; });
  const libName = name.trim().slice(0, MAX_LIBRARY_NAME);
  const make = () => libraryText(libName, description.trim(), groups.flatMap(g => g.items).filter(c => chosen.has(c.key)));

  const exportMine = async () => { const { kind, text } = await make(); await download(libraryFileName(libName, kind), text, setMade); };
  const copyMine = async () => {
    const { text: t } = await make();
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
            <h3>Make a library</h3>
            <p className="empty">Share your sub-patches and SCRIPT modules, or move them to another browser, as one .json file. Samples they use go inside it. A SCRIPT becomes a module of its own there, with the jacks its code uses.</p>
            {groups.length === 0
              ? <p className="empty">Nothing is saved yet. Right-click a sub-patch in the rack and choose <b>Save to My sub-patches</b>, or a SCRIPT module and save it under <b>Presets…</b>.</p>
              : <>
                <label htmlFor="sublib-name" className="sub">Library name</label>
                <input id="sublib-name" value={name} maxLength={MAX_LIBRARY_NAME} onChange={e => setName(e.target.value)} autoComplete="off" />
                <label htmlFor="sublib-desc" className="sub">Description (optional)</label>
                <textarea id="sublib-desc" className="prose" rows={2} value={description} maxLength={400} onChange={e => setDescription(e.target.value)} />
                <LibraryPick groups={groups} chosen={chosen} onToggle={toggle} />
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
