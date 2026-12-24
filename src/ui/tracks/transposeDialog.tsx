// Asks how far to move the song, or some bars of it, up or down, and says what does not move with it.
import { useState } from 'react';
import { midiExportTracks } from '../../core/midiExport';
import { keyAt, keyName } from '../../core/scales';
import type { Song } from '../../core/song';
import { hasRecordings, movedKey, transposeRange, transposeSong } from '../../core/songKey';
import { quoted } from '../../core/undoLabels';
import { SmallDialog } from '../smallDialog';
import { barNumber, barsText } from './barEdits';
import type { SongPart } from './keyMenu';
import type { SongEdits } from './songEdits';

/** The moves on offer, from an octave up to an octave down. */
const MOVES = Array.from({ length: 25 }, (_, i) => 12 - i);
const semitones = (n: number) => `${Math.abs(n)} ${Math.abs(n) === 1 ? 'semitone' : 'semitones'} ${n > 0 ? 'up' : 'down'}`;

/** The dialog. from, to: the beats that are moved; onClose: closes it, whether they were moved or not. */
export function TransposeDialog({ song, edits, from, to: until, onClose }: SongPart & { song: Song; edits: SongEdits; onClose(): void }) {
  const [by, setBy] = useState(0);
  const { down, up } = transposeRange(song, from, until), whole = !from && !Number.isFinite(until);
  const what = whole ? 'the song' : Number.isFinite(until) ? barsText(song, from, until) : `the bars from bar ${barNumber(song, from)} on`;
  const label = (n: number) => {
    const to = movedKey(keyAt(song, from), n);
    return `${n ? semitones(n) : 'Not moved'}${to ? `: ${keyName(to)}` : ''}`;
  };
  const own = midiExportTracks(song).filter(t => t.sequenced).map(t => quoted(t.name));
  const move = () => { edits.change(s => transposeSong(s, by, from, until), `Transposed ${what} ${semitones(by)}`); onClose(); };
  return (
    <SmallDialog id="transpose-title" title={`Transpose ${what}`} onCancel={onClose} buttons={<><button onClick={onClose}>Cancel</button><button className="primary" disabled={!by} onClick={move}>Transpose</button></>}>
      <p className="empty">Moves the notes of every track, the chords and the key{whole ? '' : ' there'}. Drums stay as they are.{!whole && ' Clips that reach over the ends of these bars are split there.'}</p>
      <label className="tl-transpose">Move
        <select autoFocus value={by} onChange={e => setBy(Number(e.target.value))}>
          {MOVES.map(n => <option key={n} value={n} disabled={n > up || n < down}>{label(n)}</option>)}
        </select>
      </label>
      {!!own.length && <p className="empty">Sequencers play their own notes, which do not move: {own.join(', ')}.</p>}
      {hasRecordings(song) && <p className="empty">Recordings keep their pitch.</p>}
    </SmallDialog>
  );
}
