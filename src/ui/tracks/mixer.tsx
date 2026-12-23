// The mixer: the master volume and then every track as a strip side by side, with its name, its buttons, what it sends to effect tracks, its pan,
// and a fader for its volume with its meter and levels in dB. It shows in the tracks pane in place of the timeline (the Mixer button).
// The controls are those of the heads of the rows (trackMix.tsx), so both change the song the same way, lines along the song included.
import { useCallback, useRef } from 'react';
import type { Engine } from '../../audio/Engine';
import { instrumentName } from '../../core/instrumentInfo';
import { isEffectTrack } from '../../core/sends';
import { MAX_TRACK_VOL, trackName, type Song, type Track } from '../../core/song';
import { Fader, volumeText } from '../fader';
import { MasterFader } from '../masterVolume';
import { useKeptScroll } from '../viewMemory';
import type { SongEdits } from './songEdits';
import { EffectChip, type TrackActions } from './trackHeader';
import { MixToggles, TrackPan, TrackSends, TrackVolume, type MixLineActions } from './trackMix';

/** The mixer. shownId: the track whose instrument is on show; effects: the song's effect tracks, which others send to, with their names. */
export function Mixer({ engine, song, shownId, effects, lines, edits, actions, live }: {
  engine: Engine; song: Song; shownId: string; effects: readonly { id: string; name: string }[]; lines: MixLineActions; edits: SongEdits;
  actions: Pick<TrackActions, 'onInstrument' | 'onAnalyse'>;
  /** Whether the meters move: not while nobody sees them. */
  live: boolean;
}) {
  const loudness = useCallback((id: string) => engine.loudness(id), [engine]);
  const box = useRef<HTMLDivElement>(null);
  useKeptScroll(box, 'mixer');
  return (
    <div className="mix" ref={box} role="region" aria-label="Mixer">
      <div className="mix-row">
        <section className="mix-strip mix-master" aria-label="Master">
          <span className="mix-name">Master</span>
          <button className="mix-analyse" onClick={() => actions.onAnalyse(null)} title="Shows a picture of how loud each pitch of the song is, over the bars that loop or are on screen">Analyse…</button>
          <MasterFader engine={engine} song={song} edits={edits} lines={lines} live={live} />
        </section>
        {song.tracks.map(t => (
          <Strip key={t.id} track={t} engine={engine} shown={t.id === shownId} effects={effects} lines={lines} edits={edits}
            onName={() => actions.onInstrument(t.id)} loudness={live ? loudness : null} />
        ))}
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
  return (
    <section className={'mix-strip' + (t.off ? ' off' : '')} aria-label={name} style={{ '--trk': t.color } as React.CSSProperties}>
      <button className="mix-name" aria-current={shown} onClick={onName} title={`${name}, played by ${instrumentName(t.instrument)}. Click to show its instrument.`}>{name}</button>
      <div className="mix-togs"><MixToggles track={t} edits={edits} /></div>
      {effect ? <EffectChip /> : <TrackSends track={t} effects={effects} edits={edits} />}
      <TrackPan track={t} engine={engine} lines={lines} edits={edits} />
      <Fader name={name} read={loudness && (() => loudness(t.id))} volume={t.vol} max={MAX_TRACK_VOL} out={out}>
        <TrackVolume track={t} engine={engine} lines={lines} edits={edits} upright onHeard={v => { if (out.current) out.current.textContent = volumeText(v); }} />
      </Fader>
    </section>
  );
}
