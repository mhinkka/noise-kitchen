// The mixer: the master volume and then every track as a strip side by side, with its name, its instrument, its buttons, what it sends to effect tracks, its pan,
// and a fader for its volume with its meter and levels in dB. It shows in the tracks pane in place of the timeline (the Mixer button).
// The controls are those of the heads of the rows (trackMix.tsx), so both change the song the same way, lines along the song included.
import { useCallback, useRef } from 'react';
import type { Engine } from '../../audio/Engine';
import type { Ducks } from '../../core/ducking';
import { instrumentName } from '../../core/instrumentInfo';
import { groupOf, membersOf } from '../../core/groups';
import { isEffectTrack } from '../../core/sends';
import { MAX_TRACK_VOL, trackName, type Song, type Track } from '../../core/song';
import { Fader, volumeText } from '../fader';
import { MasterFader } from '../masterVolume';
import { useKeptScroll } from '../viewMemory';
import type { SongEdits } from './songEdits';
import { EffectChip, type TrackActions } from './trackHeader';
import { GroupButton, tracksInSight, type GroupFolds } from './groupView';
import { InstrumentPick, type InstrumentActions } from './instrumentPick';
import { MixToggles, TrackPan, TrackSends, TrackVolume, type MixLineActions, type SendTarget } from './trackMix';

/** The mixer. shownId: the track whose instrument is on show; effects: the song's effect tracks, which others send to, with their names; ducks: the ducking of the song; folds: which groups have their tracks folded away. */
export function Mixer({ engine, song, shownId, effects, ducks, folds, lines, edits, actions, live }: {
  engine: Engine; song: Song; shownId: string; effects: readonly SendTarget[]; ducks: Ducks; folds: GroupFolds; lines: MixLineActions; edits: SongEdits;
  actions: Pick<TrackActions, 'onInstrument' | 'onAnalyse' | keyof InstrumentActions>;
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
        {tracksInSight(song, folds.has).map(t => (
          <Strip key={t.id} track={t} number={song.tracks.indexOf(t) + 1} group={groupOf(song, t)} count={membersOf(song, t.id).length} folds={folds} engine={engine} shown={t.id === shownId} effects={effects} ducks={ducks} lines={lines} edits={edits}
            actions={actions} onName={() => actions.onInstrument(t.id)} loudness={live ? loudness : null} />
        ))}
      </div>
    </div>
  );
}

/** One track's strip. number: its place in the song, from 1, as in its head; loudness: reads how loud a track is, or null while the meters rest. */
function Strip({ track: t, number, group, count, folds, engine, shown, effects, ducks, lines, edits, actions, onName, loudness }: {
  track: Track; number: number; engine: Engine; shown: boolean; effects: readonly SendTarget[]; ducks: Ducks;
  /** The group it is in; how many tracks it has, if it is one; and which are folded. */
  group?: Track; count: number; folds: GroupFolds; lines: MixLineActions; edits: SongEdits;
  actions: InstrumentActions; onName(): void; loudness: ((id: string) => readonly [number, number]) | null;
}) {
  const name = trackName(t), effect = isEffectTrack(t), out = useRef<HTMLOutputElement>(null);
  const sends = <TrackSends track={t} engine={engine} effects={effects} ducks={ducks} edits={edits} />;
  return (
    <section className={'mix-strip' + (t.off || group?.off ? ' off' : '') + (group ? ' in-group' : '')} aria-label={name} style={{ '--trk': t.color, ...(group ? { '--grp': group.color } : {}) } as React.CSSProperties}>
      <span className="trk-num">{number}</span>
      <button className="mix-name" aria-current={shown} onClick={onName} title={`${name}, played by ${instrumentName(t.instrument)}. Click to show its instrument.`}>{name}</button>
      {!t.isGroup && <InstrumentPick track={t} wide actions={actions} />}
      <div className="mix-togs"><MixToggles track={t} edits={edits} /></div>
      {effect || t.isGroup
        ? <div className="mix-group">{effect ? <EffectChip /> : <GroupButton name={name} count={count} folded={folds.has(t.id)} onFold={() => folds.toggle(t.id)} />}{sends}</div>
        : sends}
      <TrackPan track={t} engine={engine} lines={lines} edits={edits} />
      <Fader name={name} read={loudness && (() => loudness(t.id))} volume={t.vol} max={MAX_TRACK_VOL} out={out}>
        <TrackVolume track={t} engine={engine} lines={lines} edits={edits} upright onHeard={v => { if (out.current) out.current.textContent = volumeText(v); }} />
      </Fader>
    </section>
  );
}
