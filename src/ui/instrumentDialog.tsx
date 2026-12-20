// The Instrument properties dialog, in two tabs. General: the instrument's name and description
// (applied as you type, and undone with Undo like any other change), the modules it uses, and the
// instruments saved in this browser (folded away). Export / Import: instrument files and JSON. At the
// bottom, on both tabs: Save to browser, Share as a link and Export audio.
import { useCallback, useEffect, useRef, useState } from 'react';
import { importSamples } from '../audio/samples';
import { MAX_DESC, MAX_INSTRUMENT_NAME, moduleSummary, type InstrumentInfo } from '../core/instrumentInfo';
import { CategoryPicker } from './categoryPicker';
import type { Patch } from '../core/types';
import { inEditor } from './codeEditor';
import { prepareDownloads } from './download';
import { FileTab, type Note } from './fileTab';
import { useLiveField } from './liveField';
import { SavedItems } from './savedItems';
import { sameName } from './savedStore';
import { isPresetName } from '../presets';
import { ModuleChips } from './moduleChips';
import { ResizeGrip } from './dialogResize';
import { tabPanelProps, Tabs, type TabDef } from './tabs';
import { MarkdownBox } from './markdown';
import { MarkdownDialog } from './markdownDialog';
import { fromFile, instrumentStore, toFile } from './library';

/** The dialog's two tabs: the instrument itself, and files in and out. */
type Tab = 'general' | 'files';
const TABS: readonly TabDef<Tab>[] = [{ id: 'general', label: 'General' }, { id: 'files', label: 'Export / Import' }];
/** The description's two views: the text to edit, and how its Markdown looks. */
type DescView = 'write' | 'preview';
const DESC_VIEWS: readonly TabDef<DescView>[] = [{ id: 'write', label: 'Write' }, { id: 'preview', label: 'Preview' }];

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
  const [lib, setLib] = useState(() => instrumentStore.read());
  const [note, setNote] = useState<Note | null>(null);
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

  const exists = lib.some(x => sameName(x.name, saveName));
  const save = () => {
    if (!saveName || builtin) return;
    if (instrumentStore.save(saveName, patch)) {
      setLib(instrumentStore.read());
      setNote({ t: `Saved “${saveName}” in this browser.` });
    } else setNote({ t: 'This browser would not let the page store data. Use Export file instead.', bad: true });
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
      <SavedItems items={lib} about={p => `${p.modules.length} modules`} onLoad={x => { onLoad(x.value, x.name); onClose(); }}
        onDelete={n => { instrumentStore.remove(n); setLib(instrumentStore.read()); }}
        empty="Nothing saved yet. Instruments you save appear here, in this browser only." />
    </>
  );
  const files = <FileTab noun="instrument" name={name} text={() => toFile(name, patch)} onImport={importText} say={setNote}
    about="Share an instrument, or keep it outside this browser, as a .json file. Samples you loaded go inside the file." />;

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
