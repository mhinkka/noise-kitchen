// Record in the toolbar: the button starts and stops a recording, and the arrow beside it opens how a recording
// is made: with the metronome, and what it takes along. Small marks in the button tell which of these are on, without opening
// the menu: a metronome, brackets for the marked part, and a knob.
import { DropMenu } from './dropMenu';
import { type MenuEntry } from './menuLists';
import { getSettings, setSettings, useSettings } from './settings';
import type { Recording } from './useRecording';

/** The menu's entries, read as it opens. */
const entries = (): MenuEntry[] => {
  const { metronome, recordKnobs, punchIn } = getSettings();
  return [{
    key: 'metronome', label: 'Metronome', on: metronome, tipTitle: 'Click along while recording',
    title: 'Counts one bar in before a recording, and clicks on every beat of it. It counts for every recording: of notes, knobs or the microphone, from here, from the piano roll, and in the grid of clips to launch.',
    onSelect: () => setSettings({ metronome: !metronome }),
  }, {
    key: 'knobs', label: 'Knobs', on: recordKnobs, tipTitle: 'Record knobs too',
    title: 'A recording also writes the knobs, switches and sliders you turn, as lines along the song. When off, it writes only what you play.',
    onSelect: () => setSettings({ recordKnobs: !recordKnobs }),
  }, {
    key: 'punch', label: 'Punch in', on: punchIn, tipTitle: 'Record only the marked part',
    title: 'Records only the part marked on the strip above the bar numbers, the one the loop uses, whether the loop is on or not. The song plays two bars before it, and on after it. What you play takes the place of the notes there; a microphone recording becomes a new take.',
    onSelect: () => setSettings({ punchIn: !punchIn }),
  }];
};

/** The record button with its menu. */
export function RecordButton({ recording: { recording, toggle } }: { recording: Recording }) {
  const { metronome, recordKnobs, punchIn } = useSettings(), how = [...(metronome ? ['with the metronome'] : []), ...(recordKnobs ? ['with knobs'] : []), ...(punchIn ? ['only the marked part'] : [])];
  return (
    <span className="recsplit">
      <button className={'rec' + (recording ? ' on' : '')} aria-pressed={recording} aria-label={recording ? 'Stop recording' : ['Record', ...how].join(', ')} onClick={toggle}
        title={recording ? 'Stop recording. The song plays on.'
          : `Record what you play on the computer keyboard, the on-screen keys or MIDI as notes on the track shown${recordKnobs ? ', and the knobs you turn as lines along the song' : ''}${punchIn ? '. Only the marked part of the song is recorded (Punch in)' : ''}${metronome ? '. The metronome counts in and clicks along' : ''}`}>
        <svg viewBox="0 0 10 10" width="12" height="12" aria-hidden="true"><circle cx="5" cy="5" r="3.6" fill="currentColor" /></svg>
        {metronome && <svg className="rec-knob" viewBox="0 0 12 12" width="13" height="13" aria-hidden="true"><path d="M4.4 1.5h3.2L9.8 10.5H2.2zM6 8 9.8 2.6" /></svg>}
        {punchIn && <svg className="rec-knob" viewBox="0 0 12 12" width="13" height="13" aria-hidden="true"><path d="M4 2H1.8v8H4M8 2h2.2v8H8" /></svg>}
        {recordKnobs && <svg className="rec-knob" viewBox="0 0 12 12" width="13" height="13" aria-hidden="true"><circle cx="6" cy="6" r="4.6" /><path d="M6 6 8.6 3.4" /></svg>}
      </button>
      {/* Over the page, so that the look of the toolbar's own buttons does not reach the menu */}
      <DropMenu overPage label="How to record" buttonLabel="How to record" buttonClass="rec-more" title="Choose how to record: with the metronome or not, and what a recording takes along" button={null} entries={entries} />
    </span>
  );
}
