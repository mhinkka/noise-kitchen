// The description in the Instrument and Song properties dialogs: Markdown, written and previewed in two tabs. A
// built-in one is only shown.
import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { MAX_DESC } from '../core/instrumentInfo';
import { useLiveField } from './liveField';
import { MarkdownBox } from './markdown';
import { MarkdownDialog } from './markdownDialog';
import { tabPanelProps, Tabs, type TabDef } from './tabs';

/** The description's two views: the text to edit, and how its Markdown looks. */
type DescView = 'write' | 'preview';
const DESC_VIEWS: readonly TabDef<DescView>[] = [{ id: 'write', label: 'Write' }, { id: 'preview', label: 'Preview' }];

/**
 * The field, with its label. id: the text area's, unique on the page; title: what it describes, for the window that shows
 * a long one whole; locked: it can only be read. onChange gets the text at every change (fresh: start a new undo step).
 */
export function DescriptionField({ id, title, desc, placeholder, locked, onChange }: {
  id: string; title: string; desc: string; placeholder: string; locked: boolean; onChange(desc: string, fresh: boolean): void;
}) {
  /** Preview when there is a description to read, Write for an empty one. */
  const [chosen, setChosen] = useState<DescView>(() => (desc.trim() ? 'preview' : 'write'));
  /** Whether the description is open whole in its own window. */
  const [reading, setReading] = useState(false);
  const closeReading = useCallback(() => setReading(false), []);
  const field = useLiveField(onChange);
  const view: DescView = locked ? 'preview' : chosen;
  const tabsId = id + '-view';
  return (
    <>
      <div className="mdhead">
        {locked
          ? <span className="instlabel">Description</span>
          : <>
            <label htmlFor={id}>Description</label>
            <Tabs<DescView> tabs={DESC_VIEWS} value={view} onChange={setChosen} idBase={tabsId} label="Description" className="mdtabs" />
          </>}
      </div>
      <div className="mdbody" {...(locked ? {} : tabPanelProps(tabsId, view))}>
        {view === 'write'
          ? <>
            <textarea id={id} value={desc} maxLength={MAX_DESC} rows={5} placeholder={placeholder} {...field} />
            <p className="mdhint">Markdown works here: **bold**, *italic*, # Heading, - list, [link](https://…). Preview shows the result.</p>
          </>
          : desc.trim()
            ? <MarkdownBox text={desc} className="mdpreview" onOpen={() => setReading(true)} />
            : <p className="mdpreview empty">No description yet.</p>}
      </div>
      {/* Outside the form, whose styles would reach into it */}
      {reading && createPortal(<MarkdownDialog title={title} text={desc} onClose={closeReading} />, document.body)}
    </>
  );
}
