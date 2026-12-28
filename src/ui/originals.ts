// Finds what a track's instrument was made from: as it is in the saved or example song, saved in this browser, or built in. Asked at every
// change of an instrument, so what is read is kept until something is saved or another song is opened.
import { useMemo } from 'react';
import { asChosen, instrumentName } from '../core/instrumentInfo';
import { originalInSong, reloaded } from '../core/originalInstrument';
import { freshIds } from '../core/patch';
import type { Song, Track } from '../core/song';
import type { Patch } from '../core/types';
import { builtinOf } from '../presets';
import { isExample } from '../songs';
import { instrumentStore } from './library';
import { useSavedVersion } from './savedChanges';
import { savedSongs, unchangedSong } from './songLibrary';

/** An original, and whether it is the song's own copy, whose modules have the ids of those in the track. */
export interface Original { patch: Patch; ofSong: boolean }

/** Finds originals, reading what is saved once. Make a new one after something was saved. */
export class Originals {
  private song?: { name: string; example: boolean; value?: Song; saved: string };
  private readonly stored = new Map<string, { patch: Patch; saved: string } | undefined>();

  /** The original of a track's instrument, or undefined if it has none. Of a song's copy and a saved instrument, the one saved last. */
  of(song: Song, track: Track): Original | undefined {
    const from = this.savedSong(song), copy = from.value && originalInSong(track, from.value);
    const mine = this.instrument(track.instrument);
    if (copy && (!mine || from.saved >= mine.saved)) return { patch: copy, ofSong: true };
    return mine && { patch: mine.patch, ofSong: false };
  }

  private savedSong(song: Song) {
    const name = song.name?.trim() ?? '', example = isExample(song);
    if (this.song?.name !== name || this.song.example !== example) this.song = { name, example, value: unchangedSong(song), saved: (!example && savedSongs.find(name)?.saved) || '' };
    return this.song;
  }

  /** The built-in one it is, which counts as saved before all others, or the one saved in this browser under its name. */
  private instrument(p: Patch) {
    const name = instrumentName(p), built = builtinOf(p), key = `${built ? 'builtin' : 'saved'}:${name}`;
    if (!this.stored.has(key)) {
      const mine = built ? undefined : instrumentStore.find(name);
      this.stored.set(key, built ? { patch: asChosen(built.patch, built.name, built), saved: '' } : mine && { patch: asChosen(mine.value, mine.name), saved: mine.saved });
    }
    return this.stored.get(key);
  }
}

/** A track's instrument put back to its original. One from outside the song gets ids of its own, as any instrument loaded. */
export const backToOriginal = (now: Patch, { patch, ofSong }: Original): Patch => {
  const next = reloaded(now, patch);
  return ofSong ? next : freshIds(next);
};

/** The originals, read again whenever something was saved. */
export function useOriginals(): Originals {
  const version = useSavedVersion();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the version stands for what is saved, which is read inside
  return useMemo(() => new Originals(), [version]);
}
