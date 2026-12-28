// What colours the pads of a MIDI controller light up in, for one whose lights the app can set: each drum in the colour of its kind, bright as the
// song strikes it; without a drum kit, all in the colour of the track they play.
// The names of the drums in the piano roll have a line in the same colour, and so have the pads of KIT (ui/padLine.ts).

/** Red, green and blue, each from 0 to 1. */
export type Light = readonly [r: number, g: number, b: number];

/** The kinds of drums, by their notes in General MIDI's drum map. Pure colours, as mixed ones look alike on small lamps. */
const KINDS: readonly { notes: readonly number[]; light: Light }[] = [
  { notes: [35, 36], light: [1, 0, 0] }, // bass drums
  { notes: [37, 38, 39, 40], light: [1, 0.6, 0] }, // snares and claps
  { notes: [42, 44, 46], light: [0, 1, 0] }, // hi-hats
  { notes: [41, 43, 45, 47, 48, 50], light: [0, 0.2, 1] }, // toms
  { notes: [49, 51, 52, 53, 55, 57, 59], light: [0.8, 0, 1] }, // cymbals
];
const OTHER: Light = [0, 0.8, 0.8];
const DARK: Light = [0, 0, 0];
/** How bright a pad is while its drum is still. */
const RESTING = 0.2;

/** The light of a drum's pad, by its note: that of its kind. */
export const drumLight = (note: number): Light => KINDS.find(k => k.notes.includes(note))?.light ?? OTHER;
/** A light as a colour for the page. */
export const colorOf = (light: Light) => `rgb(${light.map(x => Math.round(x * 255)).join(' ')})`;

/** The light of a colour written as #rrggbb. */
export const lightOf = (color: string): Light => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255 || 0) as unknown as Light;

/**
 * The light of each pad, by the note it sends. pads: those notes; plays: what each of them plays, in the same order, or null for nothing, which is dark;
 * struck: the notes struck this moment; color: that of the track they play, if it is no drum kit.
 */
export function padLights(pads: readonly number[], plays: readonly (number | null)[], struck: readonly number[], color?: string): Map<number, Light> {
  return new Map(pads.map((pad, i) => {
    const n = plays[i];
    if (n === null) return [pad, DARK];
    const full = color ? lightOf(color) : drumLight(n), k = struck.includes(n) ? 1 : RESTING;
    return [pad, full.map(x => x * k) as unknown as Light];
  }));
}
