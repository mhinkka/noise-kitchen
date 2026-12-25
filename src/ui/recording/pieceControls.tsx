// The controls of the recording editor's bar that change the pieces selected: how loud they are, and how they go beside the song's tempo.
import { useState } from 'react';
import { gainDb, isAudioClip, MAX_GAIN_DB, MIN_GAIN_DB, type AudioClip } from '../../core/audioClips';
import { atSpeed, paceNow, type Pace } from '../../core/recordingPieces';
import { putClip, type Song } from '../../core/song';
import { placedClips } from '../../core/timeline';
import type { SongEdits } from '../tracks/songEdits';

/** The volume of the first piece selected, to type. Changing it changes all by the same amount; a burst of typing is one undo step. */
export function PieceVolume({ clip, change, edits, label }: { clip?: AudioClip; change(s: Song, db: number): Song; edits: SongEdits; label(): string }) {
  /** What is typed, the volume that made, by which it is known to be of this still, and whether an undo step was begun. */
  const [typing, setTyping] = useState<{ text: string; made?: number; begun: boolean } | null>(null);
  const db = clip && Math.round(Math.max(MIN_GAIN_DB, gainDb(clip.audio)) * 10) / 10;
  const typed = typing && typing.made === db ? typing : null;
  return (
    <label className="tl-snap" title="How loud the selected pieces play, in dB: 0 as they were recorded. All of them change by as much. The line across a piece does the same.">Volume
      <input type="number" className="rec-db" min={MIN_GAIN_DB} max={MAX_GAIN_DB} step={0.5} disabled={!clip} value={typed?.text ?? db ?? ''} aria-label="Volume of the selected pieces, in dB"
        onFocus={() => setTyping(null)} onBlur={() => setTyping(null)}
        onChange={e => {
          const text = e.target.value, to = Math.round(Math.min(MAX_GAIN_DB, Math.max(MIN_GAIN_DB, Number(text))) * 10) / 10, begun = !!typed?.begun;
          const by = !text || !Number.isFinite(to) || db === undefined ? 0 : to - db;
          setTyping({ text, made: by ? to : db, begun: begun || by !== 0 });
          if (!by) return;
          if (!begun) edits.begin(label());
          edits.set(s => change(s, by));
        }} />
      dB
    </label>
  );
}

/** How the selected pieces go: at their own speed, with the song, or that at half or double speed. onFit: asks how many beats the first one has, at a place of the screen. */
export function PieceTempo({ clip, song, selected, edits, change, onFit }: {
  clip?: AudioClip; song: Song; selected: readonly string[]; edits: SongEdits; change(speed: undefined): void; onFit(x: number, y: number): void;
}) {
  const { pace, speed } = clip ? paceNow(clip, song) : { pace: 'own' as Pace, speed: 1 }, percent = Math.round(speed * 100);
  const some = selected.length > 1;
  return (
    <label className="tl-snap" title="How fast the selected pieces play, at the pitch they have. Those that follow the song stay in time when its tempo changes.">Tempo
      <select value={pace} disabled={!clip} onChange={e => {
        const to = e.target.value as Pace, r = e.currentTarget.getBoundingClientRect();
        if (to === 'own') change(undefined);
        else if (to === 'follow') onFit(r.left, r.bottom + 4);
        else edits.change(s => placedClips(s, selected).reduce((x, p) => (isAudioClip(p.clip) ? putClip(x, p.trackId, atSpeed(p.clip, to, s)) : x), s), `Played ${some ? 'recordings' : 'a recording'} at ${to} speed`);
      }}>
        <option value="own">Own speed</option>
        <option value="follow">Follow the song{pace === 'follow' && percent !== 100 ? ` (${percent} %)` : ''}{pace === 'follow' ? '' : '…'}</option>
        <option value="half">Half speed</option>
        <option value="double">Double speed</option>
      </select>
    </label>
  );
}
