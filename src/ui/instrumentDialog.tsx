// The Instrument properties dialog, in two tabs. General: the instrument's name and description
// (applied as you type, and undone with Undo like any other change), the modules it uses, and the
// instruments saved in this browser (folded away). Export / Import: instrument files and JSON. At the
// bottom, on both tabs: Save to browser, Share as a link and Export audio.
import { useCallback, useEffect, useRef, useState } from 'react';
import { importSamples } from '../audio/samples';
import { MAX_DESC, MAX_INSTRUMENT_NAME, moduleSummary, type InstrumentInfo } from '../core/instrumentInfo';
import { CategoryPicker } from './categoryPicker';
import type { Patch } from '../core/types';
import { CodeEditor, inEditor } from './codeEditor';
import { prepareDownloads, saveFile } from './download';
import { isPresetName } from '../presets';
import { ModuleChips } from './moduleChips';
import { ResizeGrip } from './dialogResize';
import { tabPanelProps, Tabs, type TabDef } from './tabs';
import { MarkdownBox } from './markdown';
import { MarkdownDialog } from './markdownDialog';
import { fromFile, readLibrary, toFile, writeLibrary, type Saved } from './library';

/** The dialog's two tabs: the instrument itself, and files in and out. */
type Tab = 'general' | 'files';
const TABS: readonly TabDef<Tab>[] = [{ id: 'general', label: 'General' }, { id: 'files', label: 'Export / Import' }];
/** The description's two views: the text to edit, and how its Markdown looks. */
type DescView = 'write' | 'preview';
const DESC_VIEWS: readonly TabDef<DescView>[] = [{ id: 'write', label: 'Write' }, { id: 'preview', label: 'Preview' }];

const fileName = (n: string) => (n.trim().replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-').toLowerCase() || 'instrument') + '.json';
const when = (iso: string) => {
  const d = new Date(iso);
  return isNaN(+d) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
};

/**
 * A text field of the instrument (name or description) that applies every change at once. The first
 * change after the field gets focus starts a new undo step, so one burst of typing undoes as one.
 */
function useLiveField(onChange: (v: string, fresh: boolean) => void) {
  const fresh = useRef(true);
  return {
    onFocus: () => { fresh.current = true; },
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { onChange(e.target.value, fresh.current); fresh.current = false; },
  };
}

/**
 * The Instrument properties dialog. patch: the whole rack, with its name and description; name: the
 * name as shown (Untitled when it has none). onInfo changes the name or description (fresh: start a new
 * undo step); onLoad replaces the rack. onShare and onExportAudio close this dialog and open the
 * Share or Export audio dialog.
 */
export function InstrumentDialog({ ctx, name, patch, onInfo, onLoad, onShare, onExportAudio, onClose }: {
  ctx: BaseAudioContext; name: string; patch: Patch;
  onInfo(info: InstrumentInfo, fresh: boolean): void;
  onLoad(p: Patch, name: string): void; onShare(): void; onExportAudio(): void; onClose(): void;
}) {
  const [lib, setLib] = useState<Saved[]>(readLibrary);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [paste, setPaste] = useState('');
  const [note, setNote] = useState<{ t: string; bad?: boolean } | null>(null);
  const [tab, setTab] = useState<Tab>('general');
  /** Write or Preview for the description: Preview when there is one to read, Write for an empty one. */
  const [descView, setDescView] = useState<DescView>(() => (patch.desc?.trim() ? 'preview' : 'write'));
  /** Whether the description is open whole in its own window. */
  const [reading, setReading] = useState(false);
  const closeReading = useCallback(() => setReading(false), []);
  const nameInput = useRef<HTMLInputElement>(null);
  const nameField = useLiveField((v, fresh) => onInfo({ name: v }, fresh));
  const descField = useLiveField((v, fresh) => onInfo({ desc: v }, fresh));
  const typedName = patch.name ?? '', saveName = typedName.trim();
  /** A built-in instrument is locked: saving it and editing its description wait until it is renamed. */
  const builtin = isPresetName(saveName);
  const modules = moduleSummary(patch);
  /** A built-in instrument's description cannot be edited, so it only shows as Preview, without the tabs. */
  const view: DescView = builtin ? 'preview' : descView;

  useEffect(() => {
    nameInput.current?.focus();
    nameInput.current?.select();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !inEditor(e.target)) onClose(); }; // in a code box, Esc is the editor's
    addEventListener('keydown', esc);
    prepareDownloads();
    return () => removeEventListener('keydown', esc);
  }, [onClose]);

  const exists = lib.some(x => x.name.toLowerCase() === saveName.toLowerCase());
  const save = () => {
    if (!saveName || builtin) return;
    const next = [{ name: saveName, saved: new Date().toISOString(), patch }, ...lib.filter(x => x.name.toLowerCase() !== saveName.toLowerCase())];
    if (writeLibrary(next)) {
      setLib(next);
      setNote({ t: `Saved “${saveName}” in this browser.` });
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

  const general = (
    <>
      <form className="saveform instform" onSubmit={e => { e.preventDefault(); save(); }}>
        <label htmlFor="inst-name">Name</label>
        <input id="inst-name" ref={nameInput} value={typedName} maxLength={MAX_INSTRUMENT_NAME} autoComplete="off" placeholder="Untitled" {...nameField} />
        <div className="mdhead">
          {builtin
            ? <span className="instlabel">Description</span>
            : <>
              <label htmlFor="inst-desc">Description</label>
              <Tabs<DescView> tabs={DESC_VIEWS} value={view} onChange={setDescView} idBase="instdesc" label="Description" className="mdtabs" />
            </>}
        </div>
        <div className="mdbody" {...(builtin ? {} : tabPanelProps('instdesc', view))}>
          {view === 'write'
            ? <>
              <textarea id="inst-desc" value={patch.desc ?? ''} maxLength={MAX_DESC} rows={5} placeholder="What it is, how to play it, what to try" {...descField} />
              <p className="mdhint">Markdown works here: **bold**, *italic*, # Heading, - list, [link](https://…). Preview shows the result.</p>
            </>
            : patch.desc?.trim()
              ? <MarkdownBox text={patch.desc} className="mdpreview" onOpen={() => setReading(true)} />
              : <p className="mdpreview empty">No description yet.</p>}
        </div>
        <label htmlFor="inst-cat">Category</label>
        <CategoryPicker id="inst-cat" value={patch.category ?? ''} disabled={builtin} onChange={c => onInfo({ category: c }, true)} />
        {builtin
          ? <p className="note lock" role="status">This is a built-in instrument. Give it a name of your own to change its description and category, and to save it.</p>
          : <p className="empty">Changes apply at once; Undo takes them back. Saving under a new name keeps the old copy under its old name.</p>}
        <span className="instlabel">Used modules</span>
        <ModuleChips uses={modules} />
      </form>
      <details className="set-details saved-details">
        <summary>Saved in this browser ({lib.length})</summary>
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
      </details>
    </>
  );
  const files = (
    <>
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
    </>
  );

  return (
    <>
      <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
        <div className="lib instprops" role="dialog" aria-modal="true" aria-labelledby="lib-title">
          <header>
            <h2 id="lib-title">Instrument properties</h2>
            <button className="close" onClick={onClose} aria-label="Close">×</button>
          </header>
          <Tabs<Tab> tabs={TABS} value={tab} onChange={setTab} idBase="instprops" label="Instrument properties" />
          <section className="lib-one" {...tabPanelProps('instprops', tab)}>{tab === 'general' ? general : files}</section>
          <footer className="lib-foot">
            {note && <p className={'note' + (note.bad ? ' bad' : '')} role="status">{note.t}</p>}
            <div className="instbtns">
              <button className="primary" disabled={!saveName || builtin} onClick={save}
                title={!saveName ? 'Give the instrument a name first' : builtin ? 'A built-in instrument: rename it to save your own version' : exists ? `Replaces the copy of “${saveName}” saved in this browser` : 'Keeps this instrument in this browser, under its name'}>
                {exists ? 'Replace in browser' : 'Save to browser'}</button>
              <button onClick={onShare}
                title="A link that opens this rack, with its cables and settings, for anyone you send it to. Samples you loaded yourself are not included: export a file for those.">Share as a link…</button>
              <button onClick={onExportAudio} title="Renders the rack to an audio file, faster than real time, without playing it.">Export audio…</button>
            </div>
          </footer>
          <ResizeGrip min={{ w: 380, h: 420 }} />
        </div>
      </div>
      {reading && <MarkdownDialog title={saveName || 'Description'} text={patch.desc ?? ''} onClose={closeReading} />}
    </>
  );
}
