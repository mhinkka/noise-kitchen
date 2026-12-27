// The right side of the Libraries dialog: install a library file of either kind (sub-patches, or
// modules written as code), install the example modules, and see, export or remove the libraries
// installed in this browser.
import { useState } from 'react';
import { exportSamples, importSamples, isBuiltin } from '../audio/samples';
import { readModuleLibraryFile, writeModuleLibraryFile, type LibraryModule, type ModuleLibrary } from '../core/moduleLibraryFile';
import { readLibraryFile, samplesUsed, writeLibraryFile, type LibrarySub, type SubLibrary } from '../core/subLibraryFile';
import { EXAMPLE_LIBRARY } from '../scriptExamples';
import { CodeEditor } from './codeEditor';
import { saveFile } from './download';
import { installModules, readInstalledModules, uninstallModules } from './moduleLibraries';
import { install, readInstalled, uninstall } from './subLibraries';

export type Note = { t: string; bad?: boolean } | null;

/** A library file read and waiting to be installed. */
type Pending =
  | { kind: 'subs'; lib: SubLibrary }
  | { kind: 'modules'; lib: ModuleLibrary; skipped: string[] };

/** An installed library of either kind, as the list shows it. */
interface Row { kind: Pending['kind']; name: string; description: string; summary: string; text(): Promise<string>; remove(): void }

/** "3 sub-patches: DRUMS, BASS, LEAD". */
export const subsSummary = (subs: LibrarySub[]) => `${subs.length} sub-patch${subs.length === 1 ? '' : 'es'}${subs.length ? ': ' + subs.map(s => s.name).join(', ') : ''}`;
/** "2 modules: CRUSH, PLUCK". */
const modulesSummary = (lib: Pick<ModuleLibrary, 'modules'>) => `${lib.modules.length} module${lib.modules.length === 1 ? '' : 's'}: ${lib.modules.map(m => m.name).join(', ')}`;

/** A file name for a library: its name in lower case with dashes, then the kind's extension. */
export const libraryFileName = (name: string, kind: Pending['kind']) =>
  (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'library') + (kind === 'subs' ? '.nk-lib.json' : '.nk-modules.json');

/** The text of a sub-patch library file, with any modules written as code that go along, and with the uploaded samples its sub-patches use embedded. */
export async function subLibraryText(name: string, description: string, subs: LibrarySub[], modules?: LibraryModule[]) {
  const ids = samplesUsed(subs, isBuiltin);
  const samples = ids.length ? await exportSamples(ids) : undefined;
  return writeLibraryFile({ name, description, subs, modules, samples });
}

/** Saves a library file, saying in note how it went. */
export async function download(fileName: string, text: string, setNote: (n: Note) => void) {
  try { await saveFile(fileName, text, 'application/json'); setNote({ t: `Exported ${fileName}.` }); }
  catch { setNote({ t: 'The download was blocked or declined. Use Copy JSON and paste it into a file instead.', bad: true }); }
}

/** Every installed library, both kinds, by name. */
function rows(): Row[] {
  const subs = readInstalled().map((l): Row => ({
    kind: 'subs', name: l.name, description: l.description, summary: subsSummary(l.subs),
    text: () => subLibraryText(l.name, l.description, l.subs), remove: () => uninstall(l.name),
  }));
  const mods = readInstalledModules().map(({ library: l }): Row => ({
    kind: 'modules', name: l.name, description: l.description, summary: modulesSummary(l),
    text: async () => writeModuleLibraryFile(l), remove: () => uninstallModules(l.name),
  }));
  return [...subs, ...mods].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Installing and managing libraries. ctx decodes samples in sub-patch libraries; paste is the text in
 * the paste box (the other side may fill it); onChanged is told of every install or removal.
 */
export function InstallLibraries({ ctx, paste, setPaste, onChanged }: {
  ctx: BaseAudioContext; paste: string; setPaste(t: string): void; onChanged(msg: string): void;
}) {
  const [installed, setInstalled] = useState<Row[]>(rows);
  const [pending, setPending] = useState<Pending | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [note, setNote] = useState<Note>(null);

  /** Reads a library file of either kind and shows what is in it, to install with one more click. */
  const read = (text: string) => {
    const subs = readLibraryFile(text), mods = subs ? null : readModuleLibraryFile(text);
    const p: Pending | null = subs && !subs.subs.length && subs.modules ? { kind: 'modules', lib: { name: subs.name, description: subs.description, modules: subs.modules }, skipped: subs.skipped ?? [] } : subs ? { kind: 'subs', lib: subs } : mods ? { kind: 'modules', lib: mods.library, skipped: mods.skipped } : null;
    const empty = p && (p.kind === 'subs' ? !p.lib.subs.length : !p.lib.modules.length);
    setPending(p && !empty ? p : null);
    setNote(!p ? { t: 'That is not a library file this app understands.', bad: true }
      : empty ? { t: 'This library holds nothing this app can use.' + (p.kind === 'modules' && p.skipped.length ? ` ${p.skipped.join('; ')}.` : ''), bad: true }
      : null);
  };

  /** Installs a library of either kind and says so. */
  const installLib = async (p: Pending) => {
    if (p.kind === 'subs' && p.lib.samples) { setNote({ t: 'Loading samples…' }); await importSamples(ctx, p.lib.samples); }
    const r = p.kind === 'subs' ? install(p.lib) : installModules(p.lib);
    const code = p.kind === 'subs' && p.lib.modules, more = code ? installModules({ name: p.lib.name, description: p.lib.description, modules: code }) : r;
    if (!r || !more) { setNote({ t: 'This browser would not let the page store data, so the library could not be installed whole.', bad: true }); return; }
    setInstalled(rows());
    const n = p.kind === 'subs' ? p.lib.subs.length : p.lib.modules.length;
    const what = p.kind === 'subs' ? `sub-patch${n === 1 ? '' : 'es'}` : `module${n === 1 ? '' : 's'}`;
    const msg = `${r.replaced ? 'Replaced' : 'Installed'} the library “${p.lib.name}”: its ${n} ${what}${code ? ` and ${code.length} module${code.length === 1 ? '' : 's'} are` : n === 1 ? ' is' : ' are'} in the Add module panel.`;
    setNote({ t: msg });
    setPending(null);
    setPaste('');
    onChanged(msg);
  };

  const remove = (r: Row) => {
    r.remove();
    setInstalled(rows());
    setConfirmDel(null);
    onChanged(r.kind === 'subs'
      ? `Removed the library “${r.name}”. Sub-patches from it already in the rack stay.`
      : `Removed the library “${r.name}”. Its modules in the rack are kept as placeholders until you install it again.`);
  };

  /** The code that comes with what is waiting, and what of it was left out. */
  const code = pending?.kind === 'subs' ? pending.lib.modules : pending?.lib.modules, left = (pending?.kind === 'subs' ? pending.lib.skipped : pending?.skipped) ?? [];
  const replacing = pending && installed.some(l => (l.kind === pending.kind || (l.kind === 'modules' && !!code)) && l.name.toLowerCase() === pending.lib.name.toLowerCase());
  const hasExamples = installed.some(l => l.kind === 'modules' && l.name === EXAMPLE_LIBRARY.name);

  return <>
    <h3>Install a library</h3>
    <p className="empty">A library file holds sub-patches, modules written as code, or both. Its contents appear in the Add module panel under the library's name.</p>
    <div className="filebtns">
      <label className="filepick">Import file
        <input type="file" accept=".json,application/json" onChange={async e => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) read(await f.text());
        }} />
      </label>
      {!hasExamples && <button onClick={() => installLib({ kind: 'modules', lib: EXAMPLE_LIBRARY, skipped: [] })}
        title="CRUSH, PLUCK, DRIFT and SINE: four small modules written as code.">Install the example modules</button>}
    </div>
    <p className="sub">Or paste library JSON</p>
    <CodeEditor className="json-box" language="json" label="Library JSON" value={paste} onChange={setPaste}
      placeholder="Paste library JSON here" />
    <button disabled={!paste.trim()} onClick={() => read(paste)}>Read pasted JSON</button>
    {pending && (
      <div className="sublib-found">
        <b>{pending.lib.name}</b>
        {pending.lib.description && <span>{pending.lib.description}</span>}
        {pending.kind === 'subs' && <span>{subsSummary(pending.lib.subs)}</span>}
        {code && <span>{modulesSummary({ modules: code })}</span>}
        {code && <span className="warn">Its modules run code from whoever made the file. The code runs in the browser's audio thread, where it cannot reach this page, your saved data or the network.</span>}
        {left.length > 0 && <span className="warn">Left out: {left.join('; ')}.</span>}
        <button className="primary" onClick={() => installLib(pending)}>{replacing ? 'Replace the installed one' : 'Install'}</button>
      </div>
    )}
    {note && <p className={'note' + (note.bad ? ' bad' : '')} role="status">{note.t}</p>}
    <h3>Installed in this browser</h3>
    {installed.length === 0 && <p className="empty">No library installed yet.</p>}
    <ul className="saved">
      {installed.map(r => {
        const key = `${r.kind}:${r.name}`;
        return (
          <li key={key}>
            <div><b>{r.name}</b><span title={r.description}>{r.kind === 'subs' ? 'Sub-patches' : 'Modules'} · {r.summary}</span></div>
            <button onClick={async () => download(libraryFileName(r.name, r.kind), await r.text(), setNote)} aria-label={`Export ${r.name}`}>Export</button>
            {confirmDel === key
              ? <button className="danger" onClick={() => remove(r)}>Remove for good</button>
              : <button onClick={() => setConfirmDel(key)} aria-label={`Remove ${r.name}`}>Remove</button>}
          </li>
        );
      })}
    </ul>
  </>;
}
