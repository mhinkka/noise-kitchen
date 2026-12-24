// Record in the toolbar: the button starts and stops a recording, and the arrow beside it opens what a recording
// takes along. A small knob in the button tells that knobs are recorded too, without opening the menu.
import { DropMenu } from './dropMenu';
import { type MenuEntry } from './menuLists';
import { getSettings, setSettings, useSettings } from './settings';
import type { Recording } from './useRecording';

/** The menu's entries, read as it opens. */
const entries = (): MenuEntry[] => {
  const { recordKnobs, punchIn } = getSettings();
  return [{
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
  const { recordKnobs, punchIn } = useSettings(), how = [...(recordKnobs ? ['with knobs'] : []), ...(punchIn ? ['only the marked part'] : [])];
  return (
    <span className="recsplit">
      <button className={'rec' + (recording ? ' on' : '')} aria-pressed={recording} aria-label={recording ? 'Stop recording' : ['Record', ...how].join(', ')} onClick={toggle}
        title={recording ? 'Stop recording. The song plays on.'
          : `Record what you play on the computer keyboard, the on-screen keys or MIDI as notes on the track shown${recordKnobs ? ', and the knobs you turn as lines along the song' : ''}${punchIn ? '. Only the marked part of the song is recorded (Punch in)' : ''}`}>
        <svg viewBox="0 0 10 10" width="12" height="12" aria-hidden="true"><circle cx="5" cy="5" r="3.6" fill="currentColor" /></svg>
        {punchIn && <svg className="rec-knob" viewBox="0 0 12 12" width="13" height="13" aria-hidden="true"><path d="M4 2H1.8v8H4M8 2h2.2v8H8" /></svg>}
        {recordKnobs && <svg className="rec-knob" viewBox="0 0 12 12" width="13" height="13" aria-hidden="true"><circle cx="6" cy="6" r="4.6" /><path d="M6 6 8.6 3.4" /></svg>}
      </button>
      {/* Over the page, so that the look of the toolbar's own buttons does not reach the menu */}
      <DropMenu overPage label="What to record" buttonLabel="What to record" buttonClass="rec-more" title="Choose what a recording takes along" button={null} entries={entries} />
    </span>
  );
}
