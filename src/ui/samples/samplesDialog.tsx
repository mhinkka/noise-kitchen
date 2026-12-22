// The samples window: every sample in this browser, by category, to hear, rename, move, save and delete. What it changes are steps of the undo
// history (sampleEdits.ts), and before anything that is used is deleted it tells where. Its three parts stand side by side, or one at a time where
// there is no room.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { listSamples, measureSamples, onSamplesChanged } from '../../audio/samples';
import { MAX_CATEGORY } from '../../core/categories';
import { nameHas, onShelf, pickSamples, sortSamples, unusedOf, type PickWay, type SampleOrder, type SampleShelf } from '../../core/sampleList';
import { placeCounts, samplePlaces } from '../../core/sampleUse';
import type { Song } from '../../core/song';
import { chooseFiles } from '../chooseFiles';
import { copyText } from '../copyText';
import { ResizeGrip } from '../dialogResize';
import { useSavedVersion } from '../savedChanges';
import { AUDIO_FILES, isAudioFile, keepAudioFile, roomLeft, saveTakeFile } from '../tracks/audioTakes';
import type { Deed } from '../useHistory';
import { sampleCategories } from './sampleCategories';
import { SampleDetails, SeveralSamples, type SampleActions } from './sampleDetails';
import { SampleEdits } from './sampleEdits';
import { sizeText } from './sampleFacts';
import { sampleHolders } from './sampleHolders';
import { SamplePreview } from './samplePreview';
import { SampleShelves } from './sampleShelves';
import { SampleTable } from './sampleTable';

/** Most places named when it is asked whether to delete; the rest are counted. */
const MAX_NAMED = 8;
const NOT_STORED = 'This browser would not store the change, so it lasts only until the page is closed.';

/** What the window last said. undo: whether it was a change, which Undo takes back. */
interface Said { t: string; bad?: boolean; undo?: boolean }
/** What is asked before deleting: samples that are used, all in the list that are not, or a category with samples in it. */
type Ask = { ids: string[] } | { unused: string[] } | { category: string };

/**
 * The window. at: a sample to begin with. record: puts a step in the undo history, and onUndo takes back the last one. onTrack: closes the window
 * and shows a track of the song.
 */
export function SamplesDialog({ ctx, song, at, record, onUndo, onTrack, onClose }: {
  ctx: BaseAudioContext; song: Song; at?: string; record(deed: Deed, label: string): void; onUndo(): void; onTrack(id: string): void; onClose(): void;
}) {
  const rows = useSyncExternalStore(onSamplesChanged, listSamples), saved = useSavedVersion();
  const [shelf, setShelf] = useState<SampleShelf>('all');
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState<{ by: SampleOrder; down: boolean }>({ by: 'name', down: false });
  const [picked, setPicked] = useState<{ ids: ReadonlySet<string>; last?: string }>({ ids: new Set(at ? [at] : []), last: at });
  /** The part shown where only one fits. */
  const [part, setPart] = useState<'shelves' | 'list' | 'one'>(at ? 'one' : 'list');
  const [said, setSaid] = useState<Said | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  /** The new name of the category shown, while it is typed. */
  const [naming, setNaming] = useState<string | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [free, setFree] = useState<number>();
  const [preview] = useState(() => new SamplePreview());
  const dialog = useRef<HTMLDivElement>(null);
  const [edits] = useState(() => new SampleEdits(record, () => setSaid({ t: NOT_STORED, bad: true })));

  const holders = useMemo(() => { void saved; return sampleHolders(song); }, [song, saved]);
  const counts = useMemo(() => placeCounts(holders), [holders]);
  const uses = (id: string) => counts.get(id) ?? 0;
  const shown = useMemo(() => sortSamples(rows.filter(r => onShelf(r, shelf) && nameHas(r.name, query)), order.by, order.down, id => counts.get(id) ?? 0), [rows, shelf, query, order, counts]);
  const unused = useMemo(() => unusedOf(shown, id => counts.get(id) ?? 0), [shown, counts]);
  const chosen = useMemo(() => new Set(rows.filter(r => picked.ids.has(r.id)).map(r => r.id)), [rows, picked]);
  const own = rows.filter(r => !r.builtin), total = own.reduce((n, r) => n + (r.size ?? 0), 0);
  const one = chosen.size === 1 ? rows.find(r => chosen.has(r.id)) : undefined, category = typeof shelf === 'string' ? undefined : shelf.category;

  useEffect(() => () => preview.close(), [preview]);
  useEffect(() => { void measureSamples(); dialog.current?.focus(); }, []);
  useEffect(() => { void roomLeft().then(setFree); }, [total]);

  /** Shows what a change did. */
  const tell = (label: string | null) => { if (label) setSaid({ t: `${label}.`, undo: true }); };
  const undo = () => { onUndo(); setSaid(null); };
  const pick = (id: string, way: PickWay) => {
    setPicked({ ids: pickSamples(shown.map(r => r.id), chosen, picked.last, id, way), last: id });
    setAsk(null);
    setSaid(s => (s?.undo ? s : null));
    if (way === 'only') setPart('one');
  };
  const show = (s: SampleShelf) => { setShelf(s); setNaming(null); setAsk(null); setPart('list'); };
  const drop = (ids: string[]) => { if (playing && ids.includes(playing)) { preview.stop(); setPlaying(null); } tell(edits.delete(ids)); setAsk(null); setPart('list'); };
  const actions: SampleActions = {
    onPlay: id => {
      if (playing === id) { preview.stop(); setPlaying(null); return; }
      setPlaying(id);
      void preview.play(id, () => setPlaying(null));
    },
    onRename: (id, name) => tell(edits.rename(id, name)),
    onMove: (ids, c) => tell(edits.move(ids, c)),
    onSave: id => void saveTakeFile(ctx, id, t => setSaid({ t, bad: true })),
    onDelete: ids => { const mine = ids.filter(id => !rows.find(r => r.id === id)?.builtin); if (mine.some(uses)) setAsk({ ids: mine }); else drop(mine); },
    onTrack,
    onCopyId: id => void copyText(id).then(ok => setSaid(ok ? { t: 'Copied the identifier.' } : { t: 'The browser would not copy it.', bad: true })),
  };
  const removeCategory = (samplesToo: boolean) => { tell(edits.deleteCategory(category!, samplesToo)); show('all'); };
  const renameCategory = () => {
    const r = edits.renameCategory(category!, naming!);
    if ('error' in r) { setSaid({ t: r.error, bad: true }); return; }
    setNaming(null);
    tell(r.done);
    if (r.done) setShelf({ category: sampleCategories.rules.tidy(naming)! });
  };
  /** Adds sound files, to the category shown. */
  const load = async (files: File[]) => {
    const added: string[] = [], bad: string[] = [];
    for (const f of files) {
      setSaid({ t: `Loading ${f.name}…` });
      try { const k = await keepAudioFile(ctx, f, category); added.push(k.sample); if (k.warning) bad.push(k.warning); }
      catch (e) { bad.push(e instanceof Error ? e.message : `${f.name} could not be loaded.`); }
    }
    if (added.length) { setPicked({ ids: new Set(added), last: added[0] }); if (shelf === 'builtin') setShelf('all'); setQuery(''); }
    setSaid({ t: [added.length && `Added ${added.length === 1 ? 'a sample' : `${added.length} samples`}.`, ...bad].filter(Boolean).join(' '), bad: bad.length > 0 });
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { if (ask) setAsk(null); else onClose(); return; }
    if ((e.target as HTMLElement).closest('input:not([type=checkbox]),select')) return;
    const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (e.key === 'Delete' && chosen.size) actions.onDelete([...chosen]);
    else if (ctrl && k === 'a') setPicked({ ids: new Set(shown.map(r => r.id)) });
    else if (ctrl && k === 'z' && !e.shiftKey && said?.undo) undo();
    else return;
    e.preventDefault();
  };

  const question = () => {
    if (!ask) return null;
    const inCat = 'category' in ask ? sampleCategories.idsIn(ask.category) : [], ids = 'ids' in ask ? ask.ids : 'unused' in ask ? ask.unused : inCat;
    const places = ids.flatMap(id => samplePlaces(holders, id).map(p => (ids.length > 1 ? `“${rows.find(r => r.id === id)?.name}”: ${p.text}` : p.text)));
    return (
      <div className="set-ask smw-ask" role="group" aria-label="Delete?">
        <p><b>{'category' in ask ? `Delete the category “${ask.category}”? It has ${inCat.length === 1 ? 'one sample' : `${inCat.length} samples`}.`
          : 'unused' in ask ? `Delete ${ids.length === 1 ? 'the one sample' : `the ${ids.length} samples`} ${category ? `in “${category}”` : 'in this list'}${query.trim() ? ' with that name' : ''} that nothing in this browser uses?`
          : ids.length === 1 ? 'This sample is used. Delete it anyway?' : 'Some of these samples are used. Delete them anyway?'}</b></p>
        {places.length > 0 && <>
          <p className="empty">Used here, where nothing would be heard in {ids.length === 1 ? 'its' : 'their'} place:</p>
          <ul className="smw-uses">{places.slice(0, MAX_NAMED).map((t, i) => <li key={i}>{t}</li>)}{places.length > MAX_NAMED && <li>and {places.length - MAX_NAMED} more</li>}</ul>
        </>}
        <p className="empty">Undo brings deleted samples back until the page is closed or loaded again.</p>
        <div className="filebtns">
          {'category' in ask
            ? <><button onClick={() => removeCategory(false)}>Keep the samples</button><button className="danger" onClick={() => removeCategory(true)}>Delete the samples too</button></>
            : <button className="danger" onClick={() => drop(ids)}>Delete</button>}
          <button onClick={() => setAsk(null)}>Cancel</button>
        </div>
      </div>
    );
  };

  return (
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lib smw" role="dialog" aria-modal="true" aria-labelledby="smw-title" tabIndex={-1} ref={dialog} onKeyDown={key}
        onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.stopPropagation(); } }}
        onDrop={e => {
          const files = [...e.dataTransfer.files];
          if (!files.length) return;
          e.preventDefault();
          e.stopPropagation();
          const sounds = files.filter(isAudioFile);
          if (sounds.length) void load(sounds); else setSaid({ t: 'That is not a sound file.', bad: true });
        }}>
        <header>
          <h2 id="smw-title">Samples</h2>
          <button className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="smw-body" data-part={part}>
          <SampleShelves rows={rows} shelf={shelf} onPick={show} onDrop={actions.onMove} />
          <section className="smw-list" aria-label="Samples shown">
            <div className="smw-bar">
              <button className="smw-back" onClick={() => setPart('shelves')}>‹ Categories</button>
              <input type="search" placeholder="Find a sample" aria-label="Find a sample" value={query} onChange={e => { setQuery(e.target.value); setAsk(null); }} />
              <button onClick={() => { setPicked({ ids: new Set(unused) }); setSaid({ t: unused.length ? `Chose ${unused.length === 1 ? 'the one sample' : `${unused.length} samples`} here that nothing in this browser uses.` : 'All samples here are used.' }); }}
                data-tip="Chooses the samples in this list that nothing in this browser uses, to look through and delete.">Select unused</button>
              <button disabled={!unused.length} onClick={() => setAsk({ unused })}
                data-tip="Deletes all samples in this list, of the category shown, that nothing in this browser uses. It asks first.">Delete unused…</button>
              <button onClick={() => void chooseFiles({ accept: AUDIO_FILES, multiple: true }).then(f => { if (f.length) void load(f); })}>Load files…</button>
            </div>
            {category && (naming === null
              ? (
                <div className="smw-bar">
                  <b className="smw-cat">{category}</b>
                  <button onClick={() => setNaming(category)}>Rename</button>
                  <button onClick={() => { if (sampleCategories.count(category)) setAsk({ category }); else removeCategory(false); }}>Delete category</button>
                </div>
              ) : (
                <form className="smw-bar" onSubmit={e => { e.preventDefault(); renameCategory(); }}>
                  <input autoFocus value={naming} maxLength={MAX_CATEGORY} aria-label="Name of the category" onChange={e => setNaming(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setNaming(null); } }} />
                  <button className="primary" disabled={!naming.trim()}>Rename</button>
                  <button type="button" onClick={() => setNaming(null)}>Cancel</button>
                </form>
              ))}
            {ask && !('ids' in ask) && question()}
            <SampleTable rows={shown} chosen={chosen} by={order.by} down={order.down} uses={uses} shownFirst={at}
              empty={query ? 'No sample here has that name.' : category ? 'No samples in this category yet. Drag some here, or load files.' : 'No samples here yet. Load sound files, or drop them on this window.'}
              onSort={by => setOrder(o => ({ by, down: o.by === by ? !o.down : by !== 'name' }))} onPick={pick} />
            {chosen.size > 0 && <button className="smw-back smw-more" onClick={() => setPart('one')}>{one ? 'Show the sample chosen' : `What to do with ${chosen.size} samples`} ›</button>}
          </section>
          <section className="smw-one" aria-label="Chosen">
            <button className="smw-back" onClick={() => setPart('list')}>‹ Samples</button>
            {ask && 'ids' in ask && question()}
            {one ? <SampleDetails key={`${one.id} ${one.name}`} sample={one} places={samplePlaces(holders, one.id)} ctx={ctx} playing={playing === one.id} actions={actions} />
              : chosen.size ? <SeveralSamples ids={[...chosen]} used={[...chosen].filter(uses).length} actions={actions} />
              : <p className="empty">Choose a sample to hear and change it, or several with Ctrl, Shift or their boxes.</p>}
          </section>
        </div>
        <footer className="smw-foot">
          <span className={said?.bad ? 'bad' : ''} role="status">{said?.t}</span>
          {said?.undo && <button onClick={undo}>Undo</button>}
          <small>{own.length === 1 ? '1 sample' : `${own.length} samples`}, {sizeText(total)}{free === undefined ? '' : `. Room for about ${sizeText(Math.max(0, free))} more`}</small>
        </footer>
        <ResizeGrip min={{ w: 340, h: 360 }} />
      </div>
    </div>
  );
}
