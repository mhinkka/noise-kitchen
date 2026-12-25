// The sub-menu of scenes to put copies of the selected clips of the timeline into, in the menu of a clip on the timeline and in the recording editor.
import { copyOfClips } from '../../core/trackCopy';
import { pasteSlots } from '../../core/launchCopy';
import { addScene, sceneColor, sceneName, scenesOf } from '../../core/launchGrid';
import { MAX_SCENES, type Song } from '../../core/song';
import { placedClips } from '../../core/timeline';
import { clipsLabel } from '../../core/undoLabels';
import type { MenuChild } from '../moduleMenu';
import { getSettings } from '../settings';
import type { SongEdits } from '../tracks/songEdits';

/** The menu for the clips with these ids. linked: whether the copies stay the same as they. */
export function scenesMenu(song: Song, selected: readonly string[], linked: boolean, edits: SongEdits, flash: (text: string) => void): MenuChild {
  return {
    read: () => {
      const scenes = scenesOf(song), rows = copyOfClips(song, selected), first = placedClips(song, selected)[0]?.trackId;
      const put = (sceneId: string, s: Song = song) => {
        if (rows?.kind !== 'clips' || !first) return;
        const { song: next, ids, lost } = pasteSlots(s, rows.rows, first, sceneId, linked);
        if (!ids.length) { flash('There is no room for the clips in the grid.'); return; }
        edits.change(() => next, `${clipsLabel('Put', ids.length)} into the grid`);
        flash(`${ids.length === 1 ? 'The clip is' : `${ids.length} clips are`} in the grid now too: press Launch over the tracks to see ${ids.length === 1 ? 'it' : 'them'}.${lost ? ` ${lost} found no place.` : ''}`);
      };
      return { entries: [
        ...scenes.map(x => ({ key: x.id, label: sceneName(song, x.id), color: sceneColor(song, x, getSettings().sectionPalette), onSelect: () => put(x.id) })),
        ...(scenes.length < MAX_SCENES ? [{ key: 'new', label: 'A new scene', sep: scenes.length > 0, onSelect: () => { const more = addScene(song); put(scenesOf(more)[scenes.length].id, more); } }] : []),
      ] };
    },
    onChange: () => () => {},
  };
}
