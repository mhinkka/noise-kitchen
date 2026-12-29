// The curves by which XFADE blends two sounds, as tables for a WaveShaperNode: a voltage goes in, and out comes how loud each side is.

/** How many points a table has: more would not be heard, as the browser draws straight lines between them. */
const POINTS = 513;

/** How loud the side a fade leads to is, with the fade at x, 0 to 1: straight, or with the two sides together always equally loud. */
export const fadeGain = (x: number, linear: boolean) => (linear ? x : Math.sin((x * Math.PI) / 2));

/** The table for one side, from −1 (all of the first) to 1 (all of the second). second: for the side the fade leads to, rather than the one it leaves. */
export const fadeTable = (second: boolean, linear: boolean) =>
  Float32Array.from({ length: POINTS }, (_, i) => { const x = i / (POINTS - 1); return fadeGain(second ? x : 1 - x, linear); });
