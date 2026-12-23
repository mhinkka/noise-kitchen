// The song that the quick start with a MIDI keyboard opens: something to play for the keys, and drums for the pads.
import { freshIds } from '../../core/patch';
import { addTrack, songFromPatch, type Song } from '../../core/song';
import { PRESETS } from '../../presets';
import { asChosen } from '../../core/instrumentInfo';
import { getSettings } from '../settings';

/** What the keys and the pads play: the keys chords that answer to touch, with something for every knob of a controller to move. */
export const QUICK_KEYS = 'Lute keys', QUICK_DRUMS = 'GM drum kit';

/** A copy of an example instrument, by its name. */
function example(wanted: string) {
  const { patch, name, ...info } = PRESETS.find(p => p.name === wanted)!;
  return asChosen(freshIds(patch), name, info);
}

/** The song, new each time. A device the app does not know may have no pads: the drums are there in case it does. */
export const quickStartSong = (palette = getSettings().trackPalette): Song => addTrack(songFromPatch(example(QUICK_KEYS), palette), example(QUICK_DRUMS), palette);
