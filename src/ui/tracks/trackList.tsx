// The Tracks view: the song's tracks, one row each, with its place in the mix. Choosing a track shows its
// instrument in the rack. (The timeline beside each row comes later: see docs/daw-plan.md, phase 5.)
import { useRef } from 'react';
import { followsSong, followTrack, MAX_TRACK_VOL, mixTrack, trackName, type Song, type Track } from '../../core/song';

/** What the list needs to change the song (see History). */
interface SongEdits {
  /** Records an undo step for the changes that follow. */
  begin(): void;
  /** Changes the song without an undo step. */
  set(fn: (s: Song) => Song): void;
  /** Records an undo step and changes the song. */
  change(fn: (s: Song) => Song): void;
}

/** A volume or pan slider. All the moves of one drag, or one visit with the keyboard, make one undo step. */
function MixSlider({ label, track, value, min, max, edits, onValue }: {
  label: string; track: string; value: number; min: number; max: number; edits: SongEdits; onValue(s: Song, v: number): Song;
}) {
  const fresh = useRef(true);
  const again = () => { fresh.current = true; };
  return (
    <label className="trk-slide"><span>{label}</span>
      <input type="range" aria-label={`${label} of ${track}`} min={min} max={max} step={0.01} value={value} onPointerDown={again} onFocus={again}
        onChange={e => {
          const v = +e.target.value;
          if (fresh.current) { edits.begin(); fresh.current = false; }
          edits.set(s => onValue(s, v));
        }} />
    </label>
  );
}

/** One track's row. */
function TrackRow({ track: t, shown, only, edits, onShow, onRemove }: {
  track: Track; shown: boolean; only: boolean; edits: SongEdits; onShow(): void; onRemove(): void;
}) {
  const name = trackName(t);
  /** A button with a light, for one of the track's settings. set: the song with it switched. */
  const toggle = (kind: string, on: boolean, text: string, label: string, tip: string, set: (s: Song) => Song) => (
    <button className={`trk-tog trk-${kind}` + (on ? ' on' : '')} aria-pressed={on} aria-label={`${label} ${name}`} title={tip}
      onClick={() => edits.change(set)}><i className="swled" />{text}</button>
  );
  return (
    <li className={'trk-row' + (shown ? ' shown' : '') + (t.off ? ' is-off' : '')} style={{ '--trk': t.color } as React.CSSProperties}>
      <button className="trk-name" aria-current={shown} onClick={onShow} title="Show this track’s instrument. The keyboard and MIDI play it.">{name}</button>
      {toggle('enabled', !t.off, 'Enabled', 'Enable', t.off ? 'Enabled: this track is off and is not computed. Switch it on to play it.' : 'Enabled: switch off to stop computing this track, which spares the processor',
        s => mixTrack(s, t.id, { off: !t.off }))}
      {toggle('mute', !!t.mute, 'M', 'Mute', 'Mute: silence this track', s => mixTrack(s, t.id, { mute: !t.mute }))}
      {toggle('solo', !!t.solo, 'S', 'Solo', 'Solo: hear only the soloed tracks', s => mixTrack(s, t.id, { solo: !t.solo }))}
      {toggle('follow', followsSong(t), 'Follow', 'Follow the song with', 'Follow: this track’s sequencers start, stop and keep time with the song. Switch off to run them at their own tempo.',
        s => followTrack(s, t.id, !followsSong(t)))}
      <MixSlider label="Volume" track={name} value={t.vol} min={0} max={MAX_TRACK_VOL} edits={edits} onValue={(s, vol) => mixTrack(s, t.id, { vol })} />
      <MixSlider label="Pan" track={name} value={t.pan} min={-1} max={1} edits={edits} onValue={(s, pan) => mixTrack(s, t.id, { pan })} />
      <button className="trk-x" aria-label={`Remove ${name}`} disabled={only} onClick={onRemove}
        title={only ? 'A song keeps at least one track' : 'Remove this track and its instrument. Undo brings it back.'}>×</button>
    </li>
  );
}

/** The list of tracks, with a button to add one. */
export function TrackList({ song, shownId, edits, onShow, onAdd, onRemove }: {
  song: Song; shownId: string; edits: SongEdits; onShow(id: string): void; onAdd(): void; onRemove(id: string): void;
}) {
  return (
    <section className="trk-pane" aria-label="Tracks">
      <ul className="trk-list">
        {song.tracks.map(t => <TrackRow key={t.id} track={t} shown={t.id === shownId} only={song.tracks.length === 1} edits={edits}
          onShow={() => onShow(t.id)} onRemove={() => onRemove(t.id)} />)}
      </ul>
      <button className="trk-add" onClick={onAdd}>+ Add track</button>
    </section>
  );
}
