// The piano roll's own play and record buttons, for the chosen bars and beats, and the button for whether the other tracks play along.
import { LoopIcon } from '../loopIcon';
import type { PassageControls } from './usePassage';

/** The buttons. place: the chosen beats in words, or undefined for the whole clip. */
export function PassageBar({ passage, place }: { passage: PassageControls; place?: string }) {
  const { playing, recording, loop } = passage, what = place ?? 'the whole clip';
  return (
    <span className="tgroup tport roll-play" role="group" aria-label="Play and record the notes">
      <button className={playing ? 'on' : ''} aria-pressed={playing} aria-label={playing ? 'Stop the notes' : 'Play the notes'} onClick={passage.play}
        title={playing ? 'Stop (Shift+Space)' : `Play ${what} ${loop ? 'over and over' : 'once'} (Shift+Space). Drag on the bar numbers below to choose which bars and beats.`}>
        <svg viewBox="0 0 10 10" width="12" height="12" aria-hidden="true"><path fill="currentColor" d={playing ? 'M2 2h6v6H2z' : 'M2.5 1.2 8.8 5 2.5 8.8z'} /></svg>
      </button>
      <button className={'rec' + (recording ? ' on' : '')} aria-pressed={recording} aria-label={recording ? 'Stop recording the notes' : 'Record notes'} onClick={passage.record}
        title={recording ? 'Stop recording' : `Record what you play on the computer keyboard, the on-screen keys or MIDI into ${what}. ${loop ? 'It goes round until you stop it, and each round adds to the notes.' : 'It stops by itself at the end.'} The metronome and Quantize in the Tracks view count here too.`}>
        <svg viewBox="0 0 10 10" width="12" height="12" aria-hidden="true"><circle cx="5" cy="5" r="3.6" fill="currentColor" /></svg>
      </button>
      <button className={loop ? 'on' : ''} aria-pressed={loop} aria-label="Loop the notes" onClick={() => passage.setLoop(!loop)}
        title={loop ? `Loop: ${what} plays over and over. Click to play it once, or to the end of this round.` : `Loop: play ${what} over and over, until you stop it.`}>
        <LoopIcon />
      </button>
    </span>
  );
}

/** Whether the other tracks play along. */
export function OthersButton({ passage: { others, setOthers } }: { passage: PassageControls }) {
  return (
      <button className={'roll-others' + (others ? ' on' : '')} aria-pressed={others} onClick={() => setOthers(!others)}
        title={others ? 'The other tracks play along with these buttons. Click to hear only this track.' : 'These buttons play only this track. Click to hear the other tracks too.'}>
        <i className="swled" />Other tracks
      </button>
  );
}
