// Asks how far to move the whole song up or down, and says what does not move with it.
import { useState } from 'react';
import { midiExportTracks } from '../../core/midiExport';
import { keyName } from '../../core/scales';
import type { Song } from '../../core/song';
import { hasRecordings, movedKey, transposeRange, transposeSong } from '../../core/songKey';
import { quoted } from '../../core/undoLabels';
import { SmallDialog } from '../smallDialog';
import type { SongEdits } from './songEdits';

/** The moves on offer, from an octave up to an octave down. */
const MOVES = Array.from({ length: 25 }, (_, i) => 12 - i);
const semitones = (n: number) => `${Math.abs(n)} ${Math.abs(n) === 1 ? 'semitone' : 'semitones'} ${n > 0 ? 'up' : 'down'}`;

/** The dialog. onClose: closes it, whether the song was moved or not. */
export function TransposeDialog({ song, edits, onClose }: { song: Song; edits: SongEdits; onClose(): void }) {
  const [by, setBy] = useState(0);
  const { down, up } = transposeRange(song);
  const label = (n: number) => {
    const to = movedKey(song.key, n);
    return `${n ? semitones(n) : 'Not moved'}${to ? `: ${keyName(to)}` : ''}`;
  };
  const own = midiExportTracks(song).filter(t => t.sequenced).map(t => quoted(t.name));
  const move = () => { edits.change(s => transposeSong(s, by), `Transposed the song ${semitones(by)}`); onClose(); };
  return (
    <SmallDialog id="transpose-title" title="Transpose the song" onCancel={onClose}>
      <p className="empty">Moves the notes of every track, the chords and the key. Drums stay as they are.</p>
      <label className="tl-transpose">Move
        <select autoFocus value={by} onChange={e => setBy(Number(e.target.value))}>
          {MOVES.map(n => <option key={n} value={n} disabled={n > up || n < down}>{label(n)}</option>)}
        </select>
      </label>
      {!!own.length && <p className="empty">Sequencers play their own notes, which do not move: {own.join(', ')}.</p>}
      {hasRecordings(song) && <p className="empty">Recordings keep their pitch.</p>}
      <div className="about-bar"><button onClick={onClose}>Cancel</button><button className="primary" disabled={!by} onClick={move}>Transpose</button></div>
    </SmallDialog>
  );
}
