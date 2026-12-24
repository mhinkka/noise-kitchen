// The song's changes of key on the ruler: a mark for each, which can be dragged. The menu that chooses a key is in keyMenu.tsx.
import { keyName, type SongKey } from '../../core/scales';
import type { Song } from '../../core/song';
import { moveKey } from '../../core/songKey';
import { barNumber } from './barEdits';
import { RulerMarks, type StripView } from './rulerMarks';

/** The marks, from the key the song starts in on. onOpen: asks for the key from a beat on, at a place on the screen; onRemove: takes a change away. */
export function KeyMarks({ song, onOpen, onRemove, ...strip }: StripView & { song: Song; onOpen(x: number, y: number, beat: number): void; onRemove(beat: number): void }) {
  const mark = (beat: number, key?: SongKey) => {
    const text = key ? keyName(key) : 'No key';
    return {
      beat, text, fixed: !beat, name: `${text} from bar ${barNumber(song, beat)}`,
      tip: `${text} from here on. Click to change it${beat ? '; drag to move it to another bar' : ''}.`,
    };
  };
  return (
    <div className="tl-tempos tl-keys">
      <RulerMarks {...strip} className="tl-tempo tl-keymark" move={moveKey} moved="Moved a change of key" onOpen={onOpen} onRemove={beat => { if (beat) onRemove(beat); }}
        marks={[mark(0, song.key), ...(song.keys ?? []).map(k => mark(k.beat, k))]} />
    </div>
  );
}
