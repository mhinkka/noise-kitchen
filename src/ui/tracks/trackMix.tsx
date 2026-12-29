// A track's controls in the mix, shared by the head of its row and its strip in the mixer: the buttons with a light, its volume and pan,
// which can follow lines along the song, what it sends to effect tracks, and how much it ducks under another track.
import type { Engine } from '../../audio/Engine';
import { MIX, type MixParam } from '../../core/mixLines';
import { engineId, MAX_TRACK_VOL, MIX_PARAMS, mixTrack, soloOnly, trackName, type Song, type Track } from '../../core/song';
import { canSendTo, isEffectTrack, MAX_SEND, setSend } from '../../core/sends';
import { DUCK_DEPTH, setDuck, type Ducks } from '../../core/ducking';
import { MixSlider, type SliderLine } from '../mixSlider';
import type { OpenLines } from '../useLines';
import type { SongEdits } from './songEdits';
import { depthText } from './duckMenu';

/** What starts and removes the lines of a track's volume and pan. */
export type MixLineActions = Pick<OpenLines, 'automateMix' | 'removeMixLine'>;

/** What a slider of a track's volume or pan needs to follow its line. */
export function trackSliderLine(t: Track, param: MixParam, engine: Engine, actions: MixLineActions): SliderLine {
  const at = { module: MIX, param };
  return {
    engine, id: engineId(t.id, MIX), pd: MIX_PARAMS[param], lined: !!t.auto?.[param]?.length,
    onAutomate: () => actions.automateMix(t.id, at), onRemove: () => actions.removeMixLine(t.id, at),
  };
}

/** What a click on one of the track's settings does, for its undo step. was: whether it was on before the click; name: the track's, quoted. */
const SWITCHED: Record<string, (was: boolean, name: string) => string> = {
  enabled: (was, n) => `Switched ${n} ${was ? 'off' : 'on'}`,
  mute: (was, n) => `${was ? 'Unmuted' : 'Muted'} ${n}`,
  solo: (was, n) => (was ? `Took the solo off ${n}` : `Soloed ${n}`),
  mic: (was, n) => `Made ${n} record ${was ? 'notes' : 'the microphone'}`,
  follow: (was, n) => (was ? `Let ${n} keep its own tempo` : `Made ${n} follow the song`),
};

/**
 * A button with a light, for one of a track's settings. kind: its class, as trk-mute; text: its face; label: what it does, before the track's
 * name, for a screen reader. set: the song with it switched, or what else a click does; trouble: why it cannot be switched on, if it cannot.
 */
export function TrackToggle({ track, kind, on, text, label, title, set, edits, trouble }: {
  track: Track; kind: string; on: boolean; text: React.ReactNode; label: string; title: string; edits: SongEdits; trouble?: string | null;
  set: ((s: Song) => Song) | { act(): void; disabled?: boolean };
}) {
  return (
    <button className={`trk-tog trk-${kind}` + (on ? ' on' : '')} aria-pressed={on} aria-label={`${label} ${trackName(track)}`} title={trouble ?? title}
      disabled={(!!trouble && !on) || (typeof set === 'object' && set.disabled)} onClick={() => (typeof set === 'object' ? set.act() : edits.change(set, (SWITCHED[kind] ?? ((was, n) => `Changed ${kind} on ${n}`))(on, `“${trackName(track)}”`)))}><i className="swled" />{text}</button>
  );
}

/** The button that solos a track, in its head, its strip in the mixer, and the editors of its clips. alone: takes the solo off all others, as in the editors, which are about one track. */
export const SoloToggle = ({ track: t, edits, alone }: { track: Track; edits: SongEdits; alone?: boolean }) => (
  <TrackToggle track={t} kind="solo" on={!!t.solo} text="S" label="Solo" title={alone ? 'Solo: hear only this track. Any other solo is switched off' : 'Solo: hear only the soloed tracks'} edits={edits} set={s => (alone && !t.solo ? soloOnly(s, t.id) : mixTrack(s, t.id, { solo: !t.solo }))} />
);

/** The buttons every track has in the mix: ON, Mute and Solo. Arm and the rest belong to the head of its row. between: what goes after ON. */
export function MixToggles({ track: t, edits, between }: { track: Track; edits: SongEdits; between?: React.ReactNode }) {
  return (
    <>
      <TrackToggle track={t} kind="enabled" on={!t.off} text="ON" label="Enable" edits={edits} set={s => mixTrack(s, t.id, { off: !t.off })}
        title={t.off ? 'Enabled: this track is off and is not computed. Switch it on to play it.' : 'Enabled: switch off to stop computing this track, which spares the processor'} />
      {between}
      <TrackToggle track={t} kind="mute" on={!!t.mute} text="M" label="Mute" title="Mute: silence this track" edits={edits} set={s => mixTrack(s, t.id, { mute: !t.mute })} />
      <SoloToggle track={t} edits={edits} />
    </>
  );
}

/** A track's volume slider. upright: as the fader of a mixer; onHeard: told the volume heard while a line or a recording moves it. */
export function TrackVolume({ track: t, engine, lines, edits, upright, onHeard }: {
  track: Track; engine: Engine; lines: MixLineActions; edits: SongEdits; upright?: boolean; onHeard?(v: number): void;
}) {
  return (
    <MixSlider label={`Volume of ${trackName(t)}`} title="Volume" short="Vol" value={t.vol} min={0} max={MAX_TRACK_VOL} text={`${Math.round(t.vol * 100)}%`} edits={edits}
      onValue={(s, vol) => mixTrack(s, t.id, { vol })} line={{ ...trackSliderLine(t, 'vol', engine, lines), onHeard }} upright={upright} />
  );
}

/** A track's pan slider. */
export function TrackPan({ track: t, engine, lines, edits }: { track: Track; engine: Engine; lines: MixLineActions; edits: SongEdits }) {
  return (
    <MixSlider label={`Pan of ${trackName(t)}`} title="Pan" short="Pan" value={t.pan} min={-1} max={1} edits={edits}
      onValue={(s, pan) => mixTrack(s, t.id, { pan })} line={trackSliderLine(t, 'pan', engine, lines)} />
  );
}

/** An effect track, as those that may send to it know it. */
export interface SendTarget { id: string; name: string; group?: string }

/** The sliders of what a track sends to each effect track but itself, after its volume and pan, and of how much it ducks under another, lit by how much it does now, with the tracks that duck under it; nothing when there are none. ducks: the ducking of the song. */
export function TrackSends({ track: t, engine, effects, ducks, edits }: { track: Track; engine: Engine; effects: readonly SendTarget[]; ducks: Ducks; edits: SongEdits }) {
  const name = trackName(t), to = isEffectTrack(t) ? [] : effects.filter(x => canSendTo(t, x)), { duck } = t, by = duck && ducks.sources.find(x => x.id === duck.by);
  const under = ducks.under.get(t.id)?.map(trackName).join(', ');
  if (!to.length && !by && !under) return null;
  return (
    <div className="trk-sends" role="group" aria-label={`Sends and ducking of ${name}`}>
      {to.map(x => (
        <MixSlider key={x.id} label={`Send from ${name} to ${x.name}`} short={`→ ${x.name}`}
          title={`Send to ${x.name}: how much of this track goes into that effect track, after its volume and pan. Double-click for none.`}
          value={t.sends?.[x.id] ?? 0} min={0} max={MAX_SEND} reset={0} text={`${Math.round((t.sends?.[x.id] ?? 0) * 100)}%`} edits={edits}
          onValue={(s, v) => setSend(s, t.id, x.id, v)} />
      ))}
      {by && duck && (
        <MixSlider label={`Ducking of ${name} under ${trackName(by)}`} short={`↓ ${trackName(by)}`}
          title={`Ducks under ${trackName(by)}: how much softer this track gets while that one sounds. It lights up as it does. The ⋯ menu of the track has the rest.`}
          value={duck.depth} min={DUCK_DEPTH.min} max={DUCK_DEPTH.max} reset={DUCK_DEPTH.usual} text={depthText(duck.depth)} edits={edits}
          onValue={(s, depth) => setDuck(s, t.id, { ...duck, depth })} reached={() => engine.ducked(t.id) / duck.depth} />
      )}
      {under && <span className="trk-under" title={`These get softer while ${name} sounds: ${under}. The ↓ slider of each sets how much.`}>↑ {under}</span>}
    </div>
  );
}
