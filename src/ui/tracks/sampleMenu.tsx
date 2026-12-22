// Putting a stored sample on a track: the list that opens where the lane was right-clicked, with a field to find one by name, and an entry
// for loading a file. What is offered is in core/sampleChoice.ts.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { listSamples, onSamplesChanged } from '../../audio/samples';
import { sampleGroups } from '../../core/sampleChoice';
import { ModuleMenu } from '../moduleMenu';

/** From how many samples on there is a field to find one. */
const FIND_FROM = 8;

/** The list. title: where the sample will go; inSong: the ids of those the song plays; onPick: takes the id of one; onFile: asks for a file instead. */
export function SampleMenu({ x, y, title, inSong, onPick, onFile, onClose }: {
  x: number; y: number; title: string; inSong: readonly string[]; onPick(id: string): void; onFile(): void; onClose(): void;
}) {
  const all = useSyncExternalStore(onSamplesChanged, listSamples), [query, setQuery] = useState('');
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // After the menu, which gives the keyboard to its first entry. Not on a touch screen, where a keyboard would cover the list
    if (!matchMedia('(hover:hover)').matches) return undefined;
    const t = requestAnimationFrame(() => field.current?.focus());
    return () => cancelAnimationFrame(t);
  }, []);
  const groups = sampleGroups(all, inSong, query), first = groups[0]?.samples[0];
  const choose = (id: string) => { onClose(); onPick(id); };
  return (
    <ModuleMenu x={x} y={y} title={title} items={[{ act: 'file', label: 'Load a sound file…', sep: true }]} onPick={onFile} onClose={onClose}>
      {all.length >= FIND_FROM && (
        <input ref={field} className="pm-search tl-samplefind" type="search" placeholder="Find a sample" aria-label="Find a sample" value={query} onChange={e => setQuery(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && first) { e.preventDefault(); choose(first.id); } }} />
      )}
      <div className="tl-samplelist">
        {groups.map(g => (
          <div key={g.title} role="group" aria-label={g.title}>
            <div className="tl-samplehead" aria-hidden="true">{g.title}</div>
            {g.samples.map(s => <button key={s.id} role="menuitem" onClick={() => choose(s.id)}><span>{s.name}</span></button>)}
          </div>
        ))}
        {!groups.length && <p className="tl-samplenone" role="status">No sample has that name.</p>}
      </div>
    </ModuleMenu>
  );
}
