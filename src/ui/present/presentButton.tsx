// The Present button of the toolbar: shows the song to an audience, its lyrics over a visualizer, in place of the tracks and the instrument, and those again.
import { setSettings, useSettings } from '../settings';

/** The button. */
export function PresentButton() {
  const { present } = useSettings();
  return (
    // The second click of a double-click does not close what the first one opened
    <button className={'tl-metro' + (present ? ' on' : '')} aria-pressed={present} onClick={e => { if (e.detail < 2) setSettings({ present: !present }); }}
      title={present ? 'Present: click to go back to the tracks and the instrument' : 'Present: the lyrics of the song, large, over a picture that moves with the music. Write the words there too, and set when each line is sung.'}>
      <i className="swled" />Present
    </button>
  );
}
