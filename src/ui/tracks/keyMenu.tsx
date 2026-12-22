// The song's key, in the toolbar of the Tracks view: a button that says it, and its menu, where it is chosen, found from the notes, or
// moved together with the song. The rules are in core/scales.ts and core/songKey.ts.
import { useCallback, useMemo, useState } from 'react';
import { keyName, noteInKey, SCALE_IDS, SCALES, type ScaleId, type SongKey } from '../../core/scales';
import type { Song } from '../../core/song';
import { likelySongKeys, setSongKey } from '../../core/songKey';
import { ModuleMenu } from '../moduleMenu';
import type { SongEdits } from './songEdits';
import { TransposeDialog } from './transposeDialog';

const ROOTS = Array.from({ length: 12 }, (_, i) => i);
/** What the menu starts from while the song has no key. */
const FIRST: SongKey = { root: 0, scale: 'major' };

/** The button and its menu. */
export function KeyButton({ song, edits }: { song: Song; edits: SongEdits }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const [moving, setMoving] = useState(false);
  const close = useCallback(() => setAt(null), []), stopMoving = useCallback(() => setMoving(false), []);
  return <>
    <button className="tl-key" aria-haspopup="menu" aria-expanded={!!at}
      title="The key of the song: the piano roll marks its notes and keeps new ones in it. Choosing a key does not change how the song sounds."
      onClick={e => { const b = e.currentTarget.getBoundingClientRect(); setAt({ x: b.left, y: b.bottom + 4 }); }}>
      <span>Key</span> {song.key ? keyName(song.key) : 'none'}
    </button>
    {at && <KeyMenu {...at} song={song} edits={edits} onClose={close} onTranspose={() => setMoving(true)} />}
    {moving && <TransposeDialog song={song} edits={edits} onClose={stopMoving} />}
  </>;
}

/** The menu: the root and the scale, the likeliest keys, no key, and transposing. */
function KeyMenu({ x, y, song, edits, onClose, onTranspose }: { x: number; y: number; song: Song; edits: SongEdits; onClose(): void; onTranspose(): void }) {
  const { key } = song, now = key ?? FIRST;
  const set = (k?: SongKey) => edits.change(s => setSongKey(s, k), k ? `Set the key to ${keyName(k)}` : 'Took the key away');
  const likely = useMemo(() => likelySongKeys(song), [song]);
  const pick = (act: string) => {
    if (act === 'none') set();
    else if (act === 'transpose') onTranspose();
    else set(likely[Number(act)]);
  };
  return (
    <ModuleMenu x={x} y={y} title="Key of the song" onClose={onClose} onPick={pick}
      items={[
        ...likely.map((k, i) => ({ act: String(i), label: `${keyName(k)}`, keys: i ? undefined : 'fits best', disabled: !!key && keyName(k) === keyName(key), sep: !i })),
        { act: 'none', label: 'No key', disabled: !key, sep: true },
        { act: 'transpose', label: 'Transpose the song…', sep: true },
      ]}>
      <div className="tl-keypick">
        <select aria-label="Root" value={key ? key.root : ''} onChange={e => set({ ...now, root: Number(e.target.value) })}>
          {!key && <option value="" disabled>Note</option>}
          {ROOTS.map(root => <option key={root} value={root}>{noteInKey(root, { ...now, root })}</option>)}
        </select>
        <select aria-label="Scale" value={key ? key.scale : ''} onChange={e => set({ ...now, scale: e.target.value as ScaleId })}>
          {!key && <option value="" disabled>Scale</option>}
          {SCALE_IDS.map(id => <option key={id} value={id}>{SCALES[id].label}</option>)}
        </select>
      </div>
      {!!likely.length && <div className="modmenu-title">From the notes of the song</div>}
    </ModuleMenu>
  );
}
