// What the address of the page brings: a shared song or instrument after its "#", and after its "?" a song to open by name, to present and to
// play (core/startLink.ts). It is opened as an undoable step, and then taken out of the address, so that a reload does not open it again over
// later changes.
import { useCallback, useEffect, useState } from 'react';
import { isShareHash, isSongHash, readShareHash, readSongHash, type Shared } from '../core/shareLink';
import type { Song } from '../core/song';
import { songName } from '../core/songShare';
import { readStartLink, withoutStartLink, type StartLink } from '../core/startLink';
import { setSettings } from './settings';
import { toldInstrument } from './library';
import { songNamed, upToDate } from './songLibrary';

/** What is to begin once the user presses Start. */
export type Beginning = Pick<StartLink, 'present' | 'play'>;

const isShared = (hash: string) => isShareHash(hash) || isSongHash(hash);

/** Whether the address of the page asks for anything. */
export const addressAsks = () => isShared(location.hash) || !!readStartLink(location.search);

/** Opens what the address asks for, now and when another share link is put in it. Returns what waits for the user's press, and what to call once it is done with. All given must stay the same. */
export function useOpenedAddress({ loadSong, load, flash }: { loadSong(s: Song): unknown; load(patch: Shared['patch'], name: string): void; flash(text: string): void }): [Beginning | null, () => void] {
  const [beginning, setBeginning] = useState<Beginning | null>(null);
  useEffect(() => {
    /** Opens what is shared after the "#". Returns whether there is a song to go on with. */
    const openShared = async (hash: string) => {
      const song = await readSongHash(hash), shared = await readShareHash(hash);
      if (song) {
        loadSong(upToDate(song));
        flash(`Opened the shared song “${songName(song)}”. Undo brings back the song you had.`);
      } else if (shared) {
        load(toldInstrument({ ...shared.patch, name: shared.name }), shared.name);
        flash(`Opened the shared instrument “${shared.name}”. Undo brings back the rack you had.`);
      } else flash('That share link is damaged: it may have been cut short when it was copied.');
      return !!(song || shared);
    };
    /** Opens a song by its name. Returns whether there is one. */
    const openNamed = (name: string, mine?: boolean) => {
      const song = songNamed(name, mine);
      if (song) loadSong(song);
      flash(song ? `Opened “${songName(song)}”. Undo brings back the song you had.` : `The address asks for the song “${name.slice(0, 60)}”, which is ${mine ? 'not' : 'neither an example song nor'} saved in this browser.`);
      return !!song;
    };
    const open = async () => {
      const { hash, search, pathname } = location, asked = readStartLink(search), shared = isShared(hash);
      if (!asked && !shared) return;
      window.history.replaceState(null, '', pathname + withoutStartLink(search) + (shared ? '' : hash));
      const there = shared ? await openShared(hash) : !asked?.song || openNamed(asked.song, asked.mine);
      if (!there || !(asked?.present || asked?.play)) return;
      if (asked.present) setSettings({ present: true });
      setBeginning({ present: asked.present, play: asked.play });
    };
    void open();
    addEventListener('hashchange', open);
    return () => removeEventListener('hashchange', open);
  }, [load, loadSong, flash]);
  return [beginning, useCallback(() => setBeginning(null), [])];
}
