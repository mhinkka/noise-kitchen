// The controls of the recording editor's bar that change the pieces selected: how loud and how high they are, whether they play
// backwards, and how they go beside the song's tempo.
import { useState } from 'react';
import { gainDb, isAudioClip, MAX_GAIN_DB, MIN_GAIN_DB, type AudioClip } from '../../core/audioClips';
import { MAX_SEMIS, tidySemis } from '../../core/audioTurn';
import { atSpeed, paceNow, type Pace } from '../../core/recordingPieces';
import { putClip, type Song } from '../../core/song';
import { placedClips } from '../../core/timeline';
import { SEMIS_TIP } from '../tracks/clipMenu';
import type { SongEdits } from '../tracks/songEdits';
import type { Hits } from './useHits';

/** A number of the first piece selected, to type. Changing it changes all by the same amount; a burst of typing is one undo step. value: undefined where nothing is selected; tidy: brings what is typed within its limits. */
function PieceNumber({ name, unit, about, title, value, min, max, step, tidy, change, edits, label }: {
  name: string; unit: string; about: string; title: string; value?: number; min: number; max: number; step: number; tidy(n: number): number; change(s: Song, by: number): Song; edits: SongEdits; label(): string;
}) {
  /** What is typed, the number that made, by which it is known to be of this still, and whether an undo step was begun. */
  const [typing, setTyping] = useState<{ text: string; made?: number; begun: boolean } | null>(null);
  const typed = typing && typing.made === value ? typing : null;
  return (
    <label className="tl-snap" title={title}>{name}
      <input type="number" className="rec-db" min={min} max={max} step={step} disabled={value === undefined} value={typed?.text ?? value ?? ''} aria-label={about}
        onFocus={() => setTyping(null)} onBlur={() => setTyping(null)}
        onChange={e => {
          const text = e.target.value, to = tidy(Number(text)), begun = !!typed?.begun;
          const by = !text || !Number.isFinite(to) || value === undefined ? 0 : to - value;
          setTyping({ text, made: by ? to : value, begun: begun || by !== 0 });
          if (!by) return;
          if (!begun) edits.begin(label());
          edits.set(s => change(s, by));
        }} />
      {unit}
    </label>
  );
}

const tidyDb = (db: number) => Math.round(Math.min(MAX_GAIN_DB, Math.max(MIN_GAIN_DB, db)) * 10) / 10;

/** How loud the pieces are. */
export const PieceVolume = ({ clip, ...how }: { clip?: AudioClip; change(s: Song, db: number): Song; edits: SongEdits; label(): string }) => (
  <PieceNumber name="Volume" unit="dB" about="Volume of the selected pieces, in dB" value={clip && tidyDb(gainDb(clip.audio))} min={MIN_GAIN_DB} max={MAX_GAIN_DB} step={0.5} tidy={tidyDb} {...how}
    title="How loud the selected pieces play, in dB: 0 as they were recorded. All of them change by as much. The line across a piece does the same." />
);

/** How much higher or lower they sound. */
export const PieceTranspose = ({ clip, ...how }: { clip?: AudioClip; change(s: Song, semis: number): Song; edits: SongEdits; label(): string }) => (
  <PieceNumber name="Transpose" unit="st" about="Transpose the selected pieces, in semitones" value={clip && (clip.audio.semis ?? 0)} min={-MAX_SEMIS} max={MAX_SEMIS} step={1} tidy={tidySemis} {...how}
    title={`Plays the selected pieces higher or lower, in semitones: 12 is an octave, and 0.1 fine for tuning. They last as long as before. ${SEMIS_TIP}`} />
);

/** Whether they play backwards. */
export function PieceBack({ clip, onBack }: { clip?: AudioClip; onBack(back: boolean): void }) {
  const on = !!clip?.audio.back;
  return <button className={'tl-metro' + (on ? ' on' : '')} aria-pressed={on} disabled={!clip} onClick={() => onBack(!on)} title={`Backwards: each selected piece plays the same sound in its place, from the end to the start.${clip?.audio.rounds ? ' Only the round that plays is kept; undo brings the others back.' : ''}`}><i className="swled" />Backwards</button>;
}

/** Shows the hits, with how many of them. why: why they cannot be cut at here. */
export function PieceHitsButton({ hits: { on, setOn, share, setShare, busy }, why }: { hits: Hits; why?: string }) {
  return (
    <span className="tgroup">
      <button className={'tl-metro' + (on ? ' on' : '')} aria-pressed={on} disabled={!!why} onClick={() => setOn(!on)}
        title={why ?? 'Hits: marks where drums, notes or words are struck in the recordings. Click the flag of one to split there. The right-click menu of a piece splits at all of them, or puts them on the beat.'}><i className="swled" />Hits</button>
      {on && <input type="range" className="rec-hits" min={0} max={100} value={Math.round(share * 100)} disabled={busy} onChange={e => setShare(Number(e.target.value) / 100)} aria-label="How many hits" title="How many hits are marked: at the left only the strongest, at the right all" />}
    </span>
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
