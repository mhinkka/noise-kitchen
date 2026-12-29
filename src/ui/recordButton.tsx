// Record in the toolbar: the button starts and stops a recording, and the arrow beside it opens how a recording
// is made: what it takes along, how much of the song it is for, and whether it starts by itself. Capturing what was played without a recording is there too. Small marks in the button tell which of these are on, without opening
// the menu: brackets for the marked part, a knob, and an A for starting automatically, which blinks while it waits for someone to begin. The metronome has a button of its own (metronomeButton.tsx).
import { DropMenu } from './dropMenu';
import { type MenuEntry } from './menuLists';
import { getSettings, setSettings, useSettings } from './settings';
import type { Capture } from './useCapture';
import type { Recording } from './useRecording';

/** What capturing does. */
const CAPTURE = 'Writes what you just played into the song, as if you had recorded it: back to the last silence of two bars. Played along with the song, it goes where you heard it; with the song stopped, into the next empty bars of the track.';

/** The menu's entries, read as it opens. */
const entries = ({ on, ready, run, clear }: Capture): MenuEntry[] => {
  const { recordKnobs, recordTakes, punchIn, recordAuto } = getSettings();
  return [{
    key: 'knobs', label: 'Knobs', on: recordKnobs, tipTitle: 'Record knobs too',
    title: 'A recording also writes the knobs, switches and sliders you turn, as lines along the song. When off, it writes only what you play.',
    onSelect: () => setSettings({ recordKnobs: !recordKnobs }),
  }, {
    key: 'takes', label: 'Notes as a new take', on: recordTakes, tipTitle: 'Playing over notes',
    title: 'What you play over notes becomes a new take: the notes there are silent while you record, and are kept under it. In a loop each round is a take. When off, what you play is added to the notes there, which suits building a beat.',
    onSelect: () => setSettings({ recordTakes: !recordTakes }),
  }, {
    key: 'punch', label: 'Punch in', on: punchIn, sep: true, tipTitle: 'Record only the marked part',
    title: 'Records only the part marked on the strip above the bar numbers, the one the loop uses, whether the loop is on or not. The song plays two bars before it, and on after it. What you play takes the place of the notes there, or with Notes as a new take lies over them; a microphone recording becomes a new take. It switches Start automatically off.',
    onSelect: () => setSettings({ punchIn: !punchIn }),
  }, {
    key: 'auto', label: 'Start automatically', on: recordAuto, tipTitle: 'Just begin to play',
    title: 'On a track with R on, a recording starts by itself as you begin to play, or to sing with its microphone on, and goes on until you press Record or stop the song. What you play on a track without R is kept for ten minutes, so that you can capture it afterwards. It works with or without the metronome. It switches Punch in off, which starts at the marked part.',
    onSelect: () => setSettings({ recordAuto: !recordAuto }),
  }, {
    key: 'capture', label: 'Capture what I played', keys: 'Ctrl+Enter', disabled: !on || !ready, tipTitle: 'Capture', title: on ? CAPTURE : `${CAPTURE} It needs Start automatically.`, onSelect: run,
  }, {
    key: 'clear', label: 'Clear what is kept', disabled: !on || !ready, tipTitle: 'Start afresh',
    title: 'Forgets what you have played until now, so that Capture takes only what you play from here on. The song does not change. This cannot be undone.', onSelect: clear,
  }];
};

/** The record button with its menu. */
export function RecordButton({ recording: { recording, listening, toggle }, capture }: { recording: Recording; capture: Capture }) {
  const { metronome, countIn, recordKnobs, recordTakes, recordAuto, punchIn } = useSettings(), how = [...(metronome ? ['with the metronome'] : []), ...(recordKnobs ? ['with knobs'] : []), ...(recordTakes ? ['notes as a new take'] : []), ...(punchIn ? ['only the marked part'] : []), ...(recordAuto ? [listening ? 'waiting to start automatically' : 'starts automatically on a track with R on'] : [])];
  return (
    <span className="recsplit">
      <button className={'rec' + (recording ? ' on' : listening ? ' waits' : '')} aria-pressed={recording} aria-label={recording ? 'Stop recording' : ['Record', ...how].join(', ')} onClick={toggle}
        title={recording ? 'Stop recording. The song plays on.'
          : listening ? 'Waiting: a recording starts by itself as soon as you play, or sing with the microphone on. Press to start it now, and once more to end it. It waits because Start automatically is on in the menu beside this button, and R is on for this track.'
          : `Record what you play on the computer keyboard, the on-screen keys or MIDI as notes on the track shown${recordKnobs ? ', and the knobs you turn as lines along the song' : ''}${recordTakes ? '. Notes become a new take over those there' : ''}${punchIn ? '. Only the marked part of the song is recorded (Punch in)' : ''}${recordAuto ? '. The A tells that Start automatically is on: with R on for the track, a recording starts by itself as you begin to play' : ''}${countIn ? '. It is counted in' : ''}${metronome ? '. The metronome clicks along' : ''}`}>
        <svg viewBox="0 0 10 10" width="12" height="12" aria-hidden="true"><circle cx="5" cy="5" r="3.6" fill="currentColor" /></svg>
        {punchIn && <svg className="rec-knob" viewBox="0 0 12 12" width="13" height="13" aria-hidden="true"><path d="M4 2H1.8v8H4M8 2h2.2v8H8" /></svg>}
        {recordKnobs && <svg className="rec-knob" viewBox="0 0 12 12" width="13" height="13" aria-hidden="true"><circle cx="6" cy="6" r="4.6" /><path d="M6 6 8.6 3.4" /></svg>}
        {recordAuto && <b className="rec-auto" aria-hidden="true">A</b>}
      </button>
      {/* Over the page, so that the look of the toolbar's own buttons does not reach the menu */}
      <DropMenu overPage label="How to record" buttonLabel="How to record" buttonClass="rec-more" title="Choose how to record: what a recording takes along, whether it keeps to the marked part, and whether it starts by itself" button={null} entries={() => entries(capture)} />
    </span>
  );
}
