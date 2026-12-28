// The Instrument properties dialog, in two tabs. General: the instrument's name and description
// (applied as you type, and undone with Undo like any other change), the modules and samples it uses, and the
// instruments saved in this browser (folded away). Export / Import: instrument files, JSON,
// sharing as a link and exporting audio. At the bottom, on both tabs: Save and, for one that is saved, Delete.
import { useEffect, useRef, useState } from 'react';
import { importSamples } from '../audio/samples';
import { instrumentCategories } from '../core/categories';
import { MAX_INSTRUMENT_NAME, modulesAt, moduleSummary, type FoundModules, type InstrumentInfo } from '../core/instrumentInfo';
import { CategoryPicker } from './categoryPicker';
import { GmPicker } from './gmPicker';
import { instrumentCategoryStore } from './categoryStore';
import { sampleIds } from '../core/subpatch';
import type { Patch } from '../core/types';
import { inEditor } from './codeEditor';
import { deleteSaved } from './deletions';
import { DescriptionField } from './descriptionField';
import { DeleteSavedButton } from './deleteButton';
import { prepareDownloads } from './download';
import { copyInstrument } from './copyThing';
import { FileTab, type Note } from './fileTab';
import { useLiveField } from './liveField';
import { UsedSamples } from './samples/usedSamples';
import { namesakeText, ReplaceMine } from './replaceMine';
import { SavedItems } from './savedItems';
import { sameName } from './savedStore';
import { isBuiltin } from '../presets';
import { ModuleChips } from './moduleChips';
import { ResizeGrip } from './dialogResize';
import { tabPanelProps, Tabs, type TabDef } from './tabs';
import { fromFile, instrumentStore, toFile } from './library';

/** The dialog's two tabs: the instrument itself, and files in and out. */
type Tab = 'general' | 'files';
const TABS: readonly TabDef<Tab>[] = [{ id: 'general', label: 'General' }, { id: 'files', label: 'Export / Import' }];

/**
 * The Instrument properties dialog. patch: the whole rack, with its name and description; name: the
 * name as shown (Untitled when it has none). onInfo changes the name or description (fresh: start a new
 * undo step); onLoad replaces the rack: without it, the
 * instrument is not on a track but a copy from elsewhere (properties/storedDialogs.tsx), whose changes only Save keeps. onShare and onExportAudio close this dialog and open the
 * Share or Export audio dialog.
 */
export function InstrumentDialog({ ctx, name, patch, onInfo, onOwn, onLoad, onSample, onModules, onShare, onExportAudio, onClose }: {
  ctx: BaseAudioContext; name: string; patch: Patch;
  onInfo(info: InstrumentInfo, fresh: boolean): void;
  /** Makes a built-in instrument the user's own under its name. */
  onOwn(): void;
  /** Opens the properties of a sample that the instrument plays. */
  onSample(id: string): void;
  /** Opens the properties of modules in it. */
  onModules(found: FoundModules): void;
  onLoad?(p: Patch, name: string): void; onShare(): void; onExportAudio(): void; onClose(): void;
}) {
  const [lib, setLib] = useState(() => instrumentStore.read());
  const [note, setNote] = useState<Note | null>(null);
  const [tab, setTab] = useState<Tab>('general');
  const nameInput = useRef<HTMLInputElement>(null);
  const nameField = useLiveField((v, fresh) => onInfo({ name: v }, fresh));
  const typedName = patch.name ?? '', saveName = typedName.trim();
  /** A built-in instrument is locked: saving it and editing its description wait until it is renamed. */
  const builtin = isBuiltin(patch);
  const modules = moduleSummary(patch), samples = sampleIds(patch);

  useEffect(() => {
    nameInput.current?.focus();
    nameInput.current?.select();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !inEditor(e.target)) onClose(); }; // in a code box, Esc is the editor's
    addEventListener('keydown', esc);
    prepareDownloads();
    return () => removeEventListener('keydown', esc);
  }, [onClose]);

  /** The user's own saved under this name, if any. A built-in one is not that one, though it may replace it. */
  const namesake = lib.find(x => sameName(x.name, saveName)), mine = builtin ? undefined : namesake, exists = !!mine;
  const forget = (n: string) => {
    const gone = deleteSaved(instrumentStore, n);
    setLib(instrumentStore.read());
    setNote(gone ? { t: !onLoad ? `Deleted “${n}” from this browser. Undo brings it back.` : `Deleted “${n}” from this browser. Undo brings it back. The rack keeps the instrument until you open another.` } : { t: 'This browser would not let the page change its stored data.', bad: true });
  };
  const keep = () => {
    const kept = instrumentStore.save(saveName, patch);
    setNote(kept ? { t: `Saved “${saveName}” in this browser.` } : { t: 'This browser would not let the page store data. Use Export file instead.', bad: true });
    setLib(instrumentStore.read());
    return kept;
  };
  const save = () => { if (saveName && !builtin) keep(); };
  /** Saves a built-in one over the user's own of the same name, which it is from then on. */
  const replaceMine = () => { if (keep()) onOwn(); };
  const importText = async (text: string) => {
    const r = fromFile(text);
    if (!r) { setNote({ t: 'That is not an instrument file this rack understands.', bad: true }); return; }
    if (r.samples) { setNote({ t: 'Loading samples…' }); await importSamples(ctx, r.samples); }
    onLoad?.(r.patch, r.name);
    onClose();
  };

  const general = (
    <>
      <form className="saveform instform" onSubmit={e => { e.preventDefault(); save(); }}>
        <label htmlFor="inst-name">Name</label>
        <input id="inst-name" ref={nameInput} value={typedName} maxLength={MAX_INSTRUMENT_NAME} autoComplete="off" placeholder="Untitled" {...nameField} />
        <DescriptionField id="inst-desc" title={saveName || 'Description'} desc={patch.desc ?? ''} locked={builtin}
          placeholder="What it is, how to play it, what to try" onChange={(v, fresh) => onInfo({ desc: v }, fresh)} />
        <label htmlFor="inst-cat">Category</label>
        <CategoryPicker store={instrumentCategoryStore} id="inst-cat" value={patch.category ?? ''} disabled={builtin} onChange={c => onInfo({ category: c }, true)} />
        <label htmlFor="inst-gm" data-tip-title="MIDI program" data-tip="Which instrument of General MIDI this one stands for. General MIDI is the standard list of 128 instruments that MIDI files choose from by number. It does not change the sound; search finds the instrument by the number and the name.">MIDI program</label>
        <GmPicker id="inst-gm" value={patch.gm} disabled={builtin} onChange={gm => onInfo({ gm }, true)} />
        {builtin
          ? <p className="note lock" role="status">{namesake ? namesakeText('a built-in instrument', 'instrument') : 'This is a built-in instrument. Give it a name of your own to change its description, category and MIDI program, and to save it.'}</p>
          : !onLoad ? <p className="empty">This is not the instrument of a track: your tracks stay as they are. What you change here is kept when you press Save.</p>
          : <p className="empty">Changes apply at once; Undo takes them back. Saving under a new name keeps the old copy under its old name.</p>}
        <span className="instlabel">Used modules</span>
        <ModuleChips uses={modules} onPick={path => { const f = modulesAt(patch, path); if (f) onModules(f); }} />
        {samples.length > 0 && <>
          <span className="instlabel">Used samples</span>
          <UsedSamples list={samples.map(id => ({ id }))} onSample={onSample} />
        </>}
      </form>
      {onLoad && <SavedItems items={lib} about={p => `${p.modules.length} modules`} color={p => instrumentCategories.color(p.category)} onLoad={x => { onLoad(x.value, x.name); onClose(); }}
        onDelete={forget}
        empty="Nothing saved yet. Instruments you save appear here, in this browser only." />}
    </>
  );
  const files = <FileTab noun="instrument" name={name} text={() => toFile(name, patch)} onImport={onLoad && importText} onCopy={() => copyInstrument(patch, name)} say={setNote}
    about="Share an instrument, or keep it outside this browser, as a .json file. Samples you loaded go inside the file.">
    <button onClick={onShare}
      title="A link that opens this rack, with its cables and settings, for anyone you send it to. Samples you loaded yourself are not included: export a file for those.">Share as a link…</button>
    <button onClick={onExportAudio} title="Renders the rack to an audio file, faster than real time, without playing it.">Export audio…</button>
  </FileTab>;

  return (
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
              Save</button>
            {builtin && namesake && <ReplaceMine noun="instrument" name={namesake.name} onReplace={replaceMine} />}
            {mine && <DeleteSavedButton key={mine.name} remove={{ name: mine.name, run: () => forget(mine.name) }} />}
          </div>
        </footer>
        <ResizeGrip min={{ w: 380, h: 420 }} />
      </div>
    </div>
  );
}
