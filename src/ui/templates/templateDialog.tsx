// The Rack templates dialog: saves the rack shown as a template, chooses the one that new instruments begin with, and renames and deletes the user's own.
import { useEffect, useRef, useState } from 'react';
import { moduleSummary, moduleUseText } from '../../core/instrumentInfo';
import { isSameTemplate, type RackTemplate } from '../../core/rackTemplates';
import type { Patch } from '../../core/types';
import { BUILTIN_TEMPLATES } from '../../presets/templates';
import { DeleteSavedButton } from '../deleteButton';
import { deleteSaved } from '../deletions';
import { useSavedVersion } from '../savedChanges';
import { MAX_SAVED_NAME } from '../savedStore';
import { useSettings } from '../settings';
import { SmallDialog } from '../smallDialog';
import { defaultTemplate, ownTemplates, renameTemplate, setDefaultTemplate, templateStore } from './templateStore';

const NOT_STORED = 'This browser would not let the page store data.';
/** What the dialog has to say of the last thing done. */
interface Note { t: string; bad?: boolean }

/** The first row: a name for the rack shown, whether new instruments are to begin with it, and Save. */
function SaveRow({ patch, focus, onNote }: { patch: Patch; focus: boolean; onNote(n: Note): void }) {
  const [name, setName] = useState(''), [first, setFirst] = useState(false), field = useRef<HTMLInputElement>(null);
  useEffect(() => { if (focus) field.current?.focus(); }, [focus]);
  const n = name.trim(), old = templateStore.find(n);
  const save = () => {
    if (!n) { onNote({ t: 'Type a name for the template first.', bad: true }); field.current?.focus(); return; }
    if (!templateStore.save(n, patch)) { onNote({ t: NOT_STORED, bad: true }); return; }
    if (first) setDefaultTemplate({ name: n, mine: true });
    setName('');
    setFirst(false);
    onNote({ t: `${old ? 'Replaced' : 'Saved'} the template “${n}”.${first ? ' New instruments begin with it.' : ''}` });
  };
  return (
    <div className="tpl-save">
      <div className="sharerow presetrow">
        <input ref={field} value={name} maxLength={MAX_SAVED_NAME} placeholder="Name for the rack you have now" aria-label="Template name"
          onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') save(); }} />
        <button type="button" className="primary" disabled={!patch.modules.length} onClick={save}>{old ? 'Replace' : 'Save'}</button>
      </div>
      <label className="tpl-first"><input type="checkbox" checked={first} onChange={e => setFirst(e.target.checked)} />Use for new instruments</label>
      {!patch.modules.length && <p className="empty">Your rack is empty now. Add modules to it to save it as a template.</p>}
      {old && <p className="empty">You have a template of that name. Saving replaces it.</p>}
    </div>
  );
}

/** One template: what it holds, whether it is the default, and what can be done with it. */
function TemplateRow({ template: t, chosen, onNote }: { template: RackTemplate; chosen: boolean; onNote(n: Note): void }) {
  const [name, setName] = useState<string | null>(null);
  const rename = () => {
    const to = name?.trim();
    if (to && to !== t.name) {
      if (!renameTemplate(t.name, to)) { onNote({ t: `The name was not changed: you have another template called “${to}”, or this browser would not store it.`, bad: true }); return; }
      onNote({ t: `“${t.name}” is now called “${to}”.` });
    }
    setName(null);
  };
  return (
    <li>
      <div>
        {name === null ? <b>{t.name}</b>
          : <input className="tpl-name" autoFocus value={name} maxLength={MAX_SAVED_NAME} aria-label={`New name for ${t.name}`} onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') rename(); else if (e.key === 'Escape') { e.stopPropagation(); setName(null); } }} />}
        <span>{t.desc ?? moduleSummary(t.patch).map(moduleUseText).join(', ')}</span>
      </div>
      {chosen ? <em className="tpl-default">Default</em>
        : <button type="button" onClick={() => { setDefaultTemplate(t); onNote({ t: `New instruments begin with “${t.name}”.` }); }} aria-label={`Make ${t.name} the default`}>Make default</button>}
      {t.mine && (name === null ? <button type="button" onClick={() => setName(t.name)} aria-label={`Rename ${t.name}`}>Rename</button> : <button type="button" onClick={rename}>OK</button>)}
      {t.mine && <DeleteSavedButton remove={{ name: t.name, run: () => { onNote(deleteSaved(templateStore, t.name) ? { t: `Deleted the template “${t.name}”.${chosen ? ' New instruments begin with an empty rack.' : ''} Undo brings it back.` } : { t: NOT_STORED, bad: true }); } }} />}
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
