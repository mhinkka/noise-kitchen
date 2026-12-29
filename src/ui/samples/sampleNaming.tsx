// The name and category of a sample, to change: in the samples window and in Sample properties.
import { useEffect, useState } from 'react';
import { MAX_SAMPLE_NAME, type SampleRow } from '../../core/sampleList';
import { CategoryPicker } from '../categoryPicker';
import { useLatest } from '../hooks';
import { sampleCategories } from './sampleCategories';

/** The two fields. A name typed is kept with Enter, by leaving the field or by closing the dialog, and Esc brings back the one it had. Give it the sample's id as its key. */
export function SampleNaming({ sample, onRename, onMove }: { sample: SampleRow; onRename(id: string, name: string): void; onMove(ids: string[], category?: string): void }) {
  const { id, name, builtin } = sample;
  /** The name while it is being typed. */
  const [typed, setTyped] = useState<string | null>(null);
  const keep = () => { if (typed !== null) { setTyped(null); onRename(id, typed); } };
  // A press beside the dialog closes it before the field is left
  const latest = useLatest(keep);
  useEffect(() => () => latest.current(), [latest]);
  return <>
    <label className="smw-label" htmlFor="smw-name">Name</label>
    <input id="smw-name" className="smw-field" value={typed ?? name} maxLength={MAX_SAMPLE_NAME} disabled={builtin} autoComplete="off" data-own-esc={typed === null ? undefined : ''}
      onChange={e => setTyped(e.target.value)} onBlur={keep}
      onKeyDown={e => {
        if (e.key === 'Enter') keep();
        if (e.key === 'Escape' && typed !== null) { e.stopPropagation(); setTyped(null); }
      }} />
    {builtin
      ? <p className="empty">One of the app’s own samples, which cannot be changed or deleted.</p>
      : <>
        <label className="smw-label" htmlFor="smw-cat">Category</label>
        <CategoryPicker store={sampleCategories} id="smw-cat" value={sample.category ?? ''} onChange={c => onMove([id], c || undefined)} />
      </>}
  </>;
}
