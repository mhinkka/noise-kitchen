// Copying a whole song or instrument, from its menu, its properties or with a key, and what the user is told then.
import { instrumentName } from '../core/instrumentInfo';
import type { Song } from '../core/song';
import { songName } from '../core/songShare';
import type { Patch } from '../core/types';
import { appClipboard } from './appClipboard';

const HOW = 'Paste it with Ctrl+V (⌘V) or from the Song menu, here or in another tab or browser.';

/** Copies a song. Returns what to say. */
export const copySong = (song: Song) => { const more = appClipboard.write({ kind: 'song', song }, song); return `Copied the song “${songName(song)}”. ${HOW}${more}`; };

/** Copies an instrument. Returns what to say. */
export function copyInstrument(patch: Patch, name = instrumentName(patch)) {
  if (!patch.modules.length) return 'There is nothing to copy: the instrument has no modules yet.';
  const more = appClipboard.write({ kind: 'instrument', name, patch });
  return `Copied the instrument “${name}”. ${HOW}${more}`;
}
