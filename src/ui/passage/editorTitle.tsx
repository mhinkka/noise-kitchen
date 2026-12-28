// What the bar of an editor of clips says it shows: the track, with the line in its instrument's colour as everywhere else, and what else tells the clip from others.
import { instrumentColor } from '../../core/instrumentInfo';
import { trackName, type Track } from '../../core/song';

/** The title. more: what comes after the track's name, as the scene of a clip in the grid; left out where the ruler tells enough. */
export const EditorTitle = ({ track, more }: { track: Track; more?: string }) => (
  <span className="roll-title"><i className="pm-bar" style={{ background: instrumentColor(track.instrument) }} />{trackName(track)}{more ? ` · ${more}` : ''}</span>
);
