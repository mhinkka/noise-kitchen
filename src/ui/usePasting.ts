// Where things that are pasted go when the view that has the keyboard cannot take them, and pasting from the menus of songs and modules.
// Those of instruments do it themselves (copyEntries.ts), and the clips are the tracks' own (tracks/trackList.tsx). See decisions 154 to 156.
import { useEffect, useMemo } from 'react';
import { instrumentName } from '../core/instrumentInfo';
import type { ThingOf } from '../core/pasted';
import type { Song, Track } from '../core/song';
import { appClipboard, only, type PasteHost } from './appClipboard';
import { useLatest } from './hooks';
import { getSettings } from './settings';

/** What the app does with what is pasted. */
interface Pasting {
  song: Song;
  /** The track on show. */
  track: Track;
  /** Puts a track, or an instrument as a new track, after a track. */
  pasteAfter(id: string, copied: ThingOf<'track' | 'instrument'>): void;
  /** Gives a track another instrument. */
  loadInto(t: Track, patch: ThingOf<'instrument'>['patch'], name: string): void;
  /** Adds modules after one, or at the end. */
  pasteMods(after: string | null, withCables: boolean, clip: ThingOf<'modules'>['clip']): void;
  /** Makes the rack visible. */
  showRack(): void;
  openSong(s: Song): void;
  openFile(f: File): void;
  /** Something is about to be pasted. */
  opening(): void;
}

/** Whether the keyboard is in the tracks, rather than in the rack. */
const inTracks = () => getSettings().view === 'tracks' || !!document.activeElement?.closest('.trk-pane,.roll');

/** Takes whatever is pasted into the app. Returns what the menus do: they ask the browser for the clipboard, and what they paste goes by how the app is then. */
export function usePasting({ ctx, flash, ...given }: Pasting & { ctx: PasteHost['ctx']; flash(text: string): void }) {
  const now = useLatest(given);
  const over = useMemo(() => (x: ThingOf<'instrument'>, id?: string) => {
    const { song, track, loadInto } = now.current, t = song.tracks.find(y => y.id === id) ?? track, old = instrumentName(t.instrument), empty = !t.instrument.modules.length;
    loadInto(t, x.patch, x.name);
    flash(empty ? `Pasted the instrument “${x.name}”.` : `Pasted the instrument “${x.name}” in place of “${old}”. Undo brings that back.`);
  }, [now, flash]);
  const belowShown = useMemo(() => (x: ThingOf<'track' | 'instrument'>) => now.current.pasteAfter(now.current.track.id, x), [now]);

  useEffect(() => {
    const ends = [
      appClipboard.listen({ ctx, say: flash, openFile: f => now.current.openFile(f), opening: () => now.current.opening() }),
      appClipboard.takes('song', x => now.current.openSong(x.song)),
      appClipboard.takes('track', belowShown),
      appClipboard.takes('instrument', x => {
        // On the name of a track, that track gets it, as in the rack the one on show
        const named = document.activeElement?.closest('.trk-name')?.closest<HTMLElement>('[data-track]')?.dataset.track;
        if (inTracks() && !named) belowShown(x); else over(x, named);
      }),
      appClipboard.takes('modules', (x, shift) => { now.current.showRack(); now.current.pasteMods(null, shift, x.clip); }),
    ];
    return () => ends.forEach(end => end());
  }, [ctx, flash, now, over, belowShown]);

  return useMemo(() => ({
    /** From the Song menu: an instrument becomes a track of its own. */
    intoSong: () => { void appClipboard.fetch(only('instrument', belowShown)); },
    /** From the menu of a module: modules go after it. */
    afterModule: (id: string, withCables: boolean) => { void appClipboard.fetch(only('modules', (x, cables) => now.current.pasteMods(id, cables, x.clip)), withCables); },
  }), [now, belowShown]);
}
