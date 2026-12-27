// The buttons in the tracks' toolbar that show and hide a row over the tracks, as those of the sections and the chords.
import { setSettings, type RowShown } from '../settings';

/** Whether a row shows: as chosen, or, until the user chooses, while the song has something in it. */
export const rowShows = (chosen: RowShown, used: boolean) => chosen === 'on' || (chosen === 'auto' && used);

/** The button. row: the setting it switches; shown: whether the row shows now; about: what the row is for, shown and hidden. */
export function RowToggle({ row, name, shown, about }: { row: 'chordRow' | 'sectionRow' | 'lyricRow'; name: string; shown: boolean; about: { shown: string; hidden: string } }) {
  return (
    <button className={'tl-metro' + (shown ? ' on' : '')} aria-pressed={shown} onClick={() => setSettings({ [row]: shown ? 'off' : 'on' })}
      title={`${name}: ${shown ? `${about.shown} Click here to hide the row.` : about.hidden}`}><i className="swled" />{name}</button>
  );
}
