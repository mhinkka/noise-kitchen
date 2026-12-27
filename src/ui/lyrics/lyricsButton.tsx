// The Lyrics button of the toolbar: shows the words of the song in place of the tracks and the instrument, and those again.
import { setSettings, useSettings } from '../settings';

/** The button. */
export function LyricsButton() {
  const { lyrics } = useSettings();
  return (
    // The second click of a double-click does not close what the first one opened
    <button className={'tl-metro' + (lyrics ? ' on' : '')} aria-pressed={lyrics} onClick={e => { if (e.detail < 2) setSettings({ lyrics: !lyrics }); }}
      title={lyrics ? 'Lyrics: click to go back to the tracks and the instrument' : 'Lyrics: the words of the song, large, which follow it as it plays. Write or paste them there, and set when each line is sung.'}>
      <i className="swled" />Lyrics
    </button>
  );
}
