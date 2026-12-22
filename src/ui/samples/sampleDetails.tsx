// The right part of the samples window: the one sample chosen, to hear, rename, put in a category, save or delete, with all that is known of it and
// where it is used; or what can be done to several at once.
import { useMemo, useState, useSyncExternalStore } from 'react';
import { MAX_SAMPLE_NAME, type SampleRow } from '../../core/sampleList';
import type { SamplePlace } from '../../core/sampleUse';
import { CategoryPicker } from '../categoryPicker';
import { outline } from '../tracks/clipWave';
import { takePeaks } from '../tracks/takePeaks';
import { sampleCategories } from './sampleCategories';
import { Facts, useSampleFacts } from './sampleFacts';

/** How many points the wave is drawn with. */
const WAVE_POINTS = 300;

/** The wave of a sample. */
function Wave({ id }: { id: string }) {
  const peaks = useSyncExternalStore(takePeaks.subscribe, () => takePeaks.get(id));
  const d = useMemo(() => (typeof peaks === 'string' ? '' : outline(peaks, 0, 1, WAVE_POINTS)), [peaks]);
  return <svg className="smw-wave" viewBox="0 -1 1 2" preserveAspectRatio="none" aria-hidden="true">{d && <path d={d} />}</svg>;
}

/** What can be done to the samples chosen. */
export interface SampleActions {
  onPlay(id: string): void;
  onRename(id: string, name: string): void;
  onMove(ids: string[], category?: string): void;
  onSave(id: string): void;
  onDelete(ids: string[]): void;
  onTrack(id: string): void;
  onCopyId(id: string): void;
}

/** One sample. playing: whether it is heard now. */
export function SampleDetails({ sample, places, ctx, playing, actions }: { sample: SampleRow; places: readonly SamplePlace[]; ctx: BaseAudioContext; playing: boolean; actions: SampleActions }) {
  const { id, name, builtin } = sample, { facts, reading } = useSampleFacts(ctx, id);
  const [typed, setTyped] = useState(name);
  const rename = () => { if (typed.trim() && typed.trim() !== name) actions.onRename(id, typed); else setTyped(name); };
  return <>
    <div className="smw-hear">
      <button onClick={() => actions.onPlay(id)} aria-label={playing ? `Stop ${name}` : `Play ${name}`}>{playing ? '■' : '▶'}</button>
      <Wave id={id} />
    </div>
    <label className="smw-label" htmlFor="smw-name">Name</label>
    <input id="smw-name" value={typed} maxLength={MAX_SAMPLE_NAME} disabled={builtin} autoComplete="off" onChange={e => setTyped(e.target.value)} onBlur={rename}
      onKeyDown={e => {
        if (e.key === 'Enter') rename();
        if (e.key === 'Escape' && typed !== name) { e.stopPropagation(); setTyped(name); }
      }} />
    {builtin
      ? <p className="empty">One of the app’s own samples, which cannot be changed or deleted.</p>
      : <>
        <label className="smw-label" htmlFor="smw-cat">Category</label>
        <CategoryPicker store={sampleCategories} id="smw-cat" value={sample.category ?? ''} onChange={c => actions.onMove([id], c || undefined)} />
      </>}
    <h4>Used in</h4>
    {places.length
      ? <ul className="smw-uses">{places.map((p, i) => <li key={i}>{p.track ? <button className="smw-link" onClick={() => actions.onTrack(p.track!)}>{p.text}</button> : p.text}</li>)}</ul>
      : <p className="empty">Nothing in this browser uses it.</p>}
    <h4>Properties</h4>
    <Facts facts={[...facts, ['Identifier', <span className="smw-id"><code>{id}</code>{' '}<button className="smw-link" onClick={() => actions.onCopyId(id)}>Copy</button></span>]]} />
    {reading && <p className="empty" role="status">Reading the sample…</p>}
    <div className="smw-acts">
      <button onClick={() => actions.onSave(id)}>Save as WAV file</button>
      {!builtin && <button onClick={() => actions.onDelete([id])}>Delete</button>}
    </div>
  </>;
}

/** The value for no category in the list of where to move several. */
const NONE = '\u0000none';

/** Several samples chosen. used: how many of them something uses. */
export function SeveralSamples({ ids, used, actions }: { ids: string[]; used: number; actions: SampleActions }) {
  return <>
    <p><b>{ids.length} samples chosen</b></p>
    <p className="empty">{used ? `${used} of them ${used === 1 ? 'is' : 'are'} used by something in this browser.` : 'Nothing in this browser uses them.'}</p>
    <label className="smw-label" htmlFor="smw-move">Category</label>
    <select id="smw-move" value="" onChange={e => actions.onMove(ids, e.target.value === NONE ? undefined : e.target.value)}>
      <option value="" disabled>Move them to…</option>
      <option value={NONE}>No category</option>
      {sampleCategories.own().map(c => <option key={c} value={c}>{c}</option>)}
    </select>
    <div className="smw-acts"><button onClick={() => actions.onDelete(ids)}>Delete {ids.length} samples</button></div>
  </>;
}
