// The Rack templates dialog: saves the rack shown as a template, chooses the one that new instruments begin with, and renames, describes and deletes the user's own.
import { type RefObject, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { moduleSummary } from '../../core/instrumentInfo';
import { isSameTemplate, type RackTemplate } from '../../core/rackTemplates';
import type { Patch } from '../../core/types';
import { BUILTIN_TEMPLATES } from '../../presets/templates';
import { DeleteSavedButton } from '../deleteButton';
import { deleteSaved } from '../deletions';
import { DescriptionField } from '../descriptionField';
import { MarkdownBox } from '../markdown';
import { MarkdownDialog } from '../markdownDialog';
import { ModuleChips } from '../moduleChips';
import { useSavedVersion } from '../savedChanges';
import { MAX_SAVED_NAME } from '../savedStore';
import { useSettings } from '../settings';
import { SmallDialog } from '../smallDialog';
import { defaultTemplate, editTemplate, ownTemplates, setDefaultTemplate, templateStore } from './templateStore';

const NOT_STORED = 'This browser would not let the page store data.';
/** What the dialog has to say of the last thing done. */
interface Note { t: string; bad?: boolean }

/** A name with the button that keeps it, and a description under it: for the rack shown, and for a template being changed. */
function Fields({ id, label, placeholder, name, desc, field, button, disabled, onName, onDesc, onKeep, onEscape }: {
  id: string; label: string; placeholder?: string; name: string; desc: string; field?: RefObject<HTMLInputElement>; button: string; disabled?: boolean;
  onName(x: string): void; onDesc(x: string): void; onKeep(): void; onEscape?(): void;
}) {
  return (
    <>
      <div className="sharerow presetrow">
        <input ref={field} autoFocus={!!onEscape} value={name} maxLength={MAX_SAVED_NAME} placeholder={placeholder} aria-label={label} onChange={e => onName(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') onKeep(); else if (e.key === 'Escape' && onEscape) { e.stopPropagation(); onEscape(); } }} />
        <button type="button" className="primary" disabled={disabled} onClick={onKeep}>{button}</button>
        {onEscape && <button type="button" onClick={onEscape}>Cancel</button>}
      </div>
      <div className="saveform tpl-desc">
        <DescriptionField id={id} title={name.trim() || 'Description'} desc={desc} placeholder="What it is for, and what to add to it" locked={false} onChange={onDesc} />
      </div>
    </>
  );
}

/** The first row: a name and a description for the rack shown, whether new instruments are to begin with it, and Save. */
function SaveRow({ patch, focus, onNote }: { patch: Patch; focus: boolean; onNote(n: Note): void }) {
  const [name, setName] = useState(''), [desc, setDesc] = useState(''), [first, setFirst] = useState(false), field = useRef<HTMLInputElement>(null);
  useEffect(() => { if (focus) field.current?.focus(); }, [focus]);
  const n = name.trim(), old = templateStore.find(n);
  const save = () => {
    if (!n) { onNote({ t: 'Type a name for the template first.', bad: true }); field.current?.focus(); return; }
    if (!templateStore.save(n, patch, desc.trim() ? desc : old?.value.desc)) { onNote({ t: NOT_STORED, bad: true }); return; }
    if (first) setDefaultTemplate({ name: n, mine: true });
    setName('');
    setDesc('');
    setFirst(false);
    onNote({ t: `${old ? 'Replaced' : 'Saved'} the template “${n}”.${first ? ' New instruments begin with it.' : ''}` });
  };
  return (
    <div className="tpl-save">
      <Fields id="tpl-desc" label="Template name" placeholder="Name for the rack you have now" name={name} desc={desc} field={field} button={old ? 'Replace' : 'Save'} disabled={!patch.modules.length}
        onName={setName} onDesc={setDesc} onKeep={save} />
      <label className="tpl-first"><input type="checkbox" checked={first} onChange={e => setFirst(e.target.checked)} />Use for new instruments</label>
      {!patch.modules.length && <p className="empty">Your rack is empty now. Add modules to it to save it as a template.</p>}
      {old && <p className="empty">You have a template of that name. Saving replaces it, and keeps its description unless you write another.</p>}
    </div>
  );
}

/** Changes the name and the description of one of the user's own. */
function EditRow({ template: t, onNote, onDone }: { template: RackTemplate; onNote(n: Note): void; onDone(): void }) {
  const [name, setName] = useState(t.name), [desc, setDesc] = useState(t.desc ?? '');
  const keep = () => {
    const to = name.trim() || t.name;
    if (!editTemplate(t.name, to, desc)) { onNote({ t: `Nothing was changed: you have another template called “${to}”, or this browser would not store it.`, bad: true }); return; }
    onNote({ t: to === t.name ? `Changed the template “${to}”.` : `“${t.name}” is now called “${to}”.` });
    onDone();
  };
  return <li className="tpl-edit"><div><Fields id="tpl-edit-desc" label={`New name for ${t.name}`} name={name} desc={desc} button="Save" onName={setName} onDesc={setDesc} onKeep={keep} onEscape={onDone} /></div></li>;
}

/** One template: what it is for and holds, whether it is the default, and what can be done with it. */
function TemplateRow({ template: t, chosen, onNote }: { template: RackTemplate; chosen: boolean; onNote(n: Note): void }) {
  const [editing, setEditing] = useState(false), [reading, setReading] = useState(false);
  if (editing) return <EditRow template={t} onNote={onNote} onDone={() => setEditing(false)} />;
  return (
    <li>
      <div>
        <b>{t.name}</b>
        {t.desc && <MarkdownBox text={t.desc} className="tpl-about" onOpen={() => setReading(true)} />}
      </div>
      {chosen ? <em className="tpl-default">Default</em>
        : <button type="button" onClick={() => { setDefaultTemplate(t); onNote({ t: `New instruments begin with “${t.name}”.` }); }} aria-label={`Make ${t.name} the default`}>Make default</button>}
      {t.mine && <button type="button" onClick={() => setEditing(true)} aria-label={`Edit ${t.name}`} data-tip="Change its name and description.">Edit</button>}
      {t.mine && <DeleteSavedButton remove={{ name: t.name, run: () => { onNote(deleteSaved(templateStore, t.name) ? { t: `Deleted the template “${t.name}”.${chosen ? ' New instruments begin with an empty rack.' : ''} Undo brings it back.` } : { t: NOT_STORED, bad: true }); } }} />}
      {t.patch.modules.length > 0 && <ModuleChips uses={moduleSummary(t.patch)} />}
      {reading && createPortal(<MarkdownDialog title={t.name} text={t.desc ?? ''} onClose={() => setReading(false)} />, document.body)}
    </li>
  );
}

/** The dialog. patch: the rack shown; saving: it was opened to save that. */
export function TemplateDialog({ patch, saving = false, onClose }: { patch: Patch; saving?: boolean; onClose(): void }) {
  useSavedVersion();
  useSettings();
  const [note, setNote] = useState<Note | null>(null), chosen = defaultTemplate(), own = ownTemplates();
  const rows = (list: readonly RackTemplate[]) => <ul className="saved tpl-list">{list.map(t => <TemplateRow key={t.name} template={t} chosen={isSameTemplate(t, chosen)} onNote={setNote} />)}</ul>;
  return (
    <SmallDialog id="template-title" title="Rack templates" className="tpl-dialog" onCancel={onClose} resizable={{ w: 340, h: 320 }} buttons={<button type="button" onClick={onClose}>Close</button>}>
      <p className="empty">A template is a rack to begin from, with its modules, knobs and cables. “New instrument”, “New song” and a new empty track begin with a copy of the default one.</p>
      <SaveRow patch={patch} focus={saving} onNote={setNote} />
      {note && <p className={'note' + (note.bad ? ' bad' : '')} role="status">{note.t}</p>}
      <h4>My templates</h4>
      {own.length ? rows(own) : <p className="empty">None yet. Build a rack, then save it above.</p>}
      <h4>Built-in</h4>
      {rows(BUILTIN_TEMPLATES)}
    </SmallDialog>
  );
}
