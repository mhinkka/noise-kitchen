// The song's key, in the toolbar of the Tracks view: a button that says it, and the menu where the key from some bar on is chosen, found
// from the notes, or moved together with the music. The marks of its changes on the ruler are keyMarks.tsx. The rules are in core/scales.ts and core/songKey.ts.
import { useMemo } from 'react';
import { barAt } from '../../core/bars';
import { keyAt, keyName, noteInKey, SCALE_IDS, SCALES, type ScaleId, type SongKey } from '../../core/scales';
import type { Song } from '../../core/song';
import { keyEnd, likelySongKeys, putKey, removeKey, setSongKey } from '../../core/songKey';
import { ModuleMenu } from '../moduleMenu';
import { NoteSelect } from '../noteSelect';
import { barNumber } from './barEdits';
import type { SongEdits } from './songEdits';

/** What the menu starts from while the song has no key. */
const FIRST: SongKey = { root: 0, scale: 'major' };

/** The button. onOpen: opens the menu at a place on the screen; open: it is. */
export function KeyButton({ song, open, onOpen }: { song: Song; open: boolean; onOpen(x: number, y: number): void }) {
  return (
    <button className="tl-key" aria-haspopup="menu" aria-expanded={open}
      title={`The key of the song${song.keys ? ' at its start. It changes later: the marks on the ruler show where' : ''}: the piano roll marks its notes and keeps new ones in it. Choosing a key does not change how the song sounds, unless clips follow the chords: their other notes keep to the key.`}
      onClick={e => { const b = e.currentTarget.getBoundingClientRect(); onOpen(b.left, b.bottom + 4); }}>
      <span>Key</span> {song.key ? keyName(song.key) : 'none'}{song.keys ? ' …' : ''}
    </button>
  );
}

/** What there is to transpose: from one beat up to another. */
export interface SongPart { from: number; to: number }

/**
 * The menu for the key from the bar a beat is in, up to the next change: the root and the scale, the likeliest keys, no key or no change, and
 * transposing, which onTranspose asks how far. later: a beat further on whose key can be changed from here, for which onChangeAt opens the menu.
 */
export function KeyMenu({ x, y, beat, later = 0, song, edits, onClose, onChangeAt, onTranspose }: {
  x: number; y: number; beat: number; later?: number; song: Song; edits: SongEdits; onClose(): void; onChangeAt(beat: number): void; onTranspose(part: SongPart): void;
}) {
  const from = barAt(song, beat).start, to = keyEnd(song, from), key = keyAt(song, from), now = key ?? FIRST, number = barNumber(song, from), changes = song.keys?.some(k => k.beat === from);
  const set = (k: SongKey) => edits.change(s => putKey(s, from, k), `Set the key${from ? ` from bar ${number} on` : ''} to ${keyName(k)}`);
  const likely = useMemo(() => { const start = barAt(song, beat).start; return likelySongKeys(song, start, keyEnd(song, start)); }, [song, beat]);
  const next = barAt(song, later).start, part = from > 0 || Number.isFinite(to), upTo = Number.isFinite(to) ? ` to ${barNumber(song, to) - 1}` : ' on';
  const pick = (act: string) => {
    if (act === 'none') edits.change(s => setSongKey(s), 'Took the key away');
    else if (act === 'remove') edits.change(s => removeKey(s, from), 'Removed a change of key');
    else if (act === 'later') onChangeAt(next);
    else if (act === 'transpose') onTranspose({ from: 0, to: Infinity });
    else if (act === 'transposepart') onTranspose({ from, to });
    else set(likely[Number(act)]);
  };
  return (
    <ModuleMenu x={x} y={y} title={from ? `Key from bar ${number} on` : song.keys ? 'Key at the start' : 'Key of the song'} onClose={onClose} onPick={pick}
      items={[
        ...likely.map((k, i) => ({ act: String(i), label: `${keyName(k)}`, keys: i ? undefined : 'fits best', disabled: !!key && keyName(k) === keyName(key), sep: !i })),
        ...(from ? (changes ? [{ act: 'remove', label: 'Remove this change', tip: 'The key before it goes on.', sep: true }] : []) : [{ act: 'none', label: 'No key', disabled: !key, sep: true }]),
        ...(!from && next > 0 ? [{ act: 'later', label: `Change the key from bar ${barNumber(song, next)} on…`, tip: 'From the bar the playhead is in. Right-click a bar on the ruler for another.' }] : []),
        ...(part ? [{ act: 'transposepart', label: `Transpose bars ${number}${upTo}…`, tip: 'Moves the notes, chords and key of these bars.', sep: true }] : []),
        ...(from ? [] : [{ act: 'transpose', label: 'Transpose the song…', sep: !part }]),
      ]}>
      <div className="tl-keypick">
        <NoteSelect label="Root" value={key?.root} name={root => noteInKey(root, { ...now, root })} onChange={root => set({ ...now, root: root! })} />
        <select aria-label="Scale" value={key ? key.scale : ''} onChange={e => set({ ...now, scale: e.target.value as ScaleId })}>
          {!key && <option value="" disabled>Scale</option>}
          {SCALE_IDS.map(id => <option key={id} value={id}>{SCALES[id].label}</option>)}
        </select>
      </div>
      {!!likely.length && <div className="modmenu-title">{part ? 'From the notes there' : 'From the notes of the song'}</div>}
    </ModuleMenu>
  );
}
