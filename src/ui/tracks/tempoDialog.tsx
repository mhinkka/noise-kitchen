// Finding the tempo, the bars, the key and the chords of a recording: the dialog that shows what was heard, lets it be put right and checked by ear with
// clicks, and makes the song fit it. The listening is in heardForm.tsx; the rules are in core/analysis/musicHeard.ts and core/heardSong.ts.
import { useMemo, useState } from 'react';
import { heardChords, withHeard } from '../../core/heardSong';
import { barNumberAt } from '../../core/bars';
import type { Song } from '../../core/song';
import { SmallDialog } from '../smallDialog';
import { HeardState, ListenButton, useHeardMusic } from './heardForm';
import type { SongEdits } from './songEdits';

/** How many bars of chords are shown. */
const SHOWN = 32;

/** The dialog, for one recording. onClose must stay the same while it is open. */
export function TempoDialog({ ctx, song, clipId, edits, flash, onClose }: { ctx: BaseAudioContext; song: Song; clipId: string; edits: SongEdits; flash(text: string): void; onClose(): void }) {
  const heard = useHeardMusic(ctx, song, clipId), { way, key, semis } = heard, [chords, setChords] = useState(true);
  const next = useMemo(() => (way ? withHeard(song, clipId, { way, key, chords }) : undefined), [song, clipId, way, key, chords]);
  const use = () => {
    if (!way || !next) return;
    edits.change(s => withHeard(s, clipId, { way, key, chords })?.song ?? s, 'Made the song fit a recording');
    flash(`The song goes at ${Math.round(next.bpm)} bpm with the recording${next.changes ? `, with ${next.changes} tempo changes that follow it` : ''}. Its first whole bar is bar ${barNumberAt(next.song, next.bar)}.`);
    onClose();
  };
  return (
    <SmallDialog id="heard-title" title="Find tempo and chords" className="heard-dialog" onCancel={onClose} resizable={{ w: 320, h: 300 }} buttons={<>
      <ListenButton heard={heard} />
      <button className="heard-use" disabled={!next} onClick={use}>Use</button>
      <button onClick={onClose}>Cancel</button>
    </>}>
      <HeardState heard={heard} />
      {way && <>
        <div className="heard-form">
          {heard.fields}
          <label><input type="checkbox" checked={chords} onChange={e => setChords(e.target.checked)} /> Write the chords to the chord row</label>
        </div>
        <h4>Chords, bar by bar</h4>
        <p className="heard-chords">{heardChords(way, { key, semis, most: SHOWN })}</p>
        <p className="empty">These are guesses. Chords and key come out best where few instruments play at once, without much distortion.</p>
      </>}
    </SmallDialog>
  );
}
