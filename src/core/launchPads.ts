// The pads of a MIDI controller as buttons of the grid of clips to launch: which scene or clip each is for, and what light says what goes on there. Pure rules.
import { sceneState, slotState, type LaunchState, type SlotState } from './launch';
import { sceneColor, scenesOf } from './launchGrid';
import { lightOf, type Light } from './padLights';
import type { Song } from './song';

/** How many pads make a bank. */
const BANK = 8;
/** How bright a clip or a scene is while it is still; the slower half of a second of a blink is dark. */
const RESTING = 0.15;
/** How long a waiting pad stays bright and then dim, in ms. */
const BLINK = 250;

/** The bank and the place in it of a pad, both counted from 0. Bank 0 is for the scenes, any other for the clips of the track on show. */
export const padPlace = (pad: number): { bank: number; index: number } => ({ bank: Math.floor(pad / BANK), index: pad % BANK });

const lit = (is: SlotState, color: string, now: number): Light => {
  const k = is === 'empty' ? 0 : is === 'plays' ? 1 : is === 'still' ? RESTING : Math.floor(now / BLINK) % 2 ? RESTING : 1;
  return lightOf(color).map(x => x * k) as unknown as Light;
};

/** The light of each pad, by its note: dark for an empty place, dim for a clip, bright while it plays and blinking while it waits for its bar. now: the time, in ms. */
export function launchLights(pads: readonly number[], st: LaunchState, s: Song, trackId: string, now: number, palette?: readonly string[]): Map<number, Light> {
  const track = s.tracks.find(t => t.id === trackId);
  return new Map(pads.map((note, pad) => {
    const { bank, index } = padPlace(pad), scene = scenesOf(s)[index];
    if (!scene || !track) return [note, [0, 0, 0] as const];
    return [note, bank ? lit(slotState(st, s, trackId, scene.id), track.color, now) : lit(sceneState(st, s, scene.id), sceneColor(s, scene, palette), now)];
  }));
}
