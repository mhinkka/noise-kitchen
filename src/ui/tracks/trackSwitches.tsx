// The buttons with a light that set how a track plays: ON, R (arm), M, S, the microphone and F (follow the song). The head of its row has
// them, and the toolbar over its instrument.
import { followsSong, followTrack, updateTrack, type Track } from '../../core/song';
import { isEffectTrack } from '../../core/sends';
import { useMicTrouble } from '../micPermission';
import type { SongEdits } from './songEdits';
import { MixToggles, TrackToggle } from './trackMix';

/** The Mic button's face: a microphone, narrower than its name, which leaves Vol and Pan room on the same line. */
const MIC_ICON = (
  <svg className="trk-micon" viewBox="0 0 12 16" aria-hidden="true">
    <rect x="3.5" y="1" width="5" height="9" rx="2.5" /><path d="M1.5 7.5a4.5 4.5 0 0 0 9 0M6 12v3M3.5 15h5" />
  </svg>
);

/** Whether a track plays notes of its own, which effect tracks and groups do not: they have no R, microphone or F. */
export const playsNotes = (t: Track) => !t.isGroup && !isEffectTrack(t);

/** The switches of a track. armed: whether it is the one recorded; off: whether it or its group is switched off, so that it cannot be; instead: what an effect track or a group shows in the place of R. */
export function TrackSwitches({ track: t, armed, off, onArm, edits, instead }: {
  track: Track; armed: boolean; off: boolean; onArm(id: string): void; edits: SongEdits; instead?: React.ReactNode;
}) {
  const noMic = useMicTrouble();
  if (!playsNotes(t)) return <MixToggles track={t} edits={edits} between={instead} />;
  return (
    <>
      <MixToggles track={t} edits={edits} between={
        <TrackToggle track={t} kind="arm" on={armed} text="R" label="Arm" edits={edits} set={{ act: () => onArm(t.id), disabled: off }}
          title="Arm: play this track from the computer keyboard and MIDI, ready to record. The record button in the toolbar starts recording." />} />
      <TrackToggle track={t} kind="mic" on={!!t.mic} text={MIC_ICON} label="Record the microphone on" edits={edits} trouble={noMic}
        title={t.mic ? 'Mic: recording this track records the microphone or line input, as a recording on the track. Click to record notes instead.'
          : 'Mic: switch on to record a voice or an instrument from the microphone onto this track, in place of notes. Arm it with R and press record.'}
        set={s => updateTrack(s, t.id, x => { const { mic: _was, ...rest } = x; return x.mic ? rest : { ...rest, mic: true }; })} />
      <TrackToggle track={t} kind="follow" on={followsSong(t)} text="F" label="Follow the song with" edits={edits} set={s => followTrack(s, t.id, !followsSong(t))}
        title="Follow: this track’s sequencers start, stop and keep time with the song. Switch off to run them at their own tempo." />
    </>
  );
}
