// The mixer: every track as a strip side by side, with its name, its buttons, what it sends to effect tracks, its pan, a fader for its
// volume and its meter, and the master volume at the end. It shows in the tracks pane in place of the timeline (the Mixer button).
// The controls are those of the heads of the rows (trackMix.tsx), so both change the song the same way, lines along the song included.
import { useCallback, useRef } from 'react';
import type { Engine } from '../../audio/Engine';
import { instrumentName } from '../../core/instrumentInfo';
import { isEffectTrack } from '../../core/sends';
import { trackName, type Song, type Track } from '../../core/song';
import { LevelMeter } from '../levelMeter';
import { MasterVolume } from '../masterVolume';
import type { SongEdits } from './songEdits';
import { EffectChip, type TrackActions } from './trackHeader';
import { MixToggles, TrackPan, TrackSends, TrackVolume, type MixLineActions } from './trackMix';

/** The mixer. shownId: the track whose instrument is on show; effects: the song's effect tracks, which others send to, with their names. */
export function Mixer({ engine, song, shownId, effects, lines, edits, actions, live }: {
  engine: Engine; song: Song; shownId: string; effects: readonly { id: string; name: string }[]; lines: MixLineActions; edits: SongEdits;
  actions: Pick<TrackActions, 'onInstrument'>;
  /** Whether the meters move: not while nobody sees them. */
  live: boolean;
}) {
  const loudness = useCallback((id: string) => engine.loudness(id), [engine]);
  return (
    <div className="mix" role="region" aria-label="Mixer">
      <div className="mix-row">
        {song.tracks.map(t => (
          <Strip key={t.id} track={t} engine={engine} shown={t.id === shownId} effects={effects} lines={lines} edits={edits}
            onName={() => actions.onInstrument(t.id)} loudness={live ? loudness : null} />
        ))}
        <section className="mix-strip mix-master" aria-label="Master">
          <span className="mix-name">Master</span>
          <MasterVolume engine={engine} song={song} edits={edits} lines={lines} upright />
        </section>
      </div>
    </div>
  );
}

/** One track's strip. loudness: reads how loud a track is, or null while the meters rest. */
function Strip({ track: t, engine, shown, effects, lines, edits, onName, loudness }: {
  track: Track; engine: Engine; shown: boolean; effects: readonly { id: string; name: string }[]; lines: MixLineActions; edits: SongEdits;
  onName(): void; loudness: ((id: string) => readonly [number, number]) | null;
}) {
  const name = trackName(t), effect = isEffectTrack(t), out = useRef<HTMLOutputElement>(null);
  const percent = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <section className={'mix-strip' + (t.off ? ' off' : '')} aria-label={name} style={{ '--trk': t.color } as React.CSSProperties}>
      <button className="mix-name" aria-current={shown} onClick={onName} title={`${name}, played by ${instrumentName(t.instrument)}. Click to show its instrument.`}>{name}</button>
      <div className="mix-togs"><MixToggles track={t} edits={edits} /></div>
      {effect ? <EffectChip /> : <TrackSends track={t} effects={effects} edits={edits} />}
      <TrackPan track={t} engine={engine} lines={lines} edits={edits} />
      <div className="mix-fader">
        {loudness && <LevelMeter read={() => loudness(t.id)} label={`How loud ${name} is, left and right`} />}
        <TrackVolume track={t} engine={engine} lines={lines} edits={edits} upright onHeard={v => { if (out.current) out.current.textContent = percent(v); }} />
        <output ref={out}>{percent(t.vol)}</output>
      </div>
    </section>
  );
}
