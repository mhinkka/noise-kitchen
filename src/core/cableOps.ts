// Cable colours: the palette new cables take their colours from, and pure patch edits on a cable's
// colour. Each edit returns a new patch, so the app can hand it straight to its undo history.
import { CABLE_COLOR_NAMES, CABLE_COLORS } from './cableColors';
import type { Patch } from './types';

export { CABLE_COLOR_NAMES };

/** Fewest and most colours a palette can have. */
export const MIN_PALETTE = 2, MAX_PALETTE = 12;

const HEX = /^#[0-9a-f]{6}$/;

/** A colour's name: the default ones by name, others as their #rrggbb code. */
export function cableColorName(c: string) {
  const i = (CABLE_COLORS as readonly string[]).indexOf(c.toLowerCase());
  return i >= 0 ? CABLE_COLOR_NAMES[i] : c.toUpperCase();
}

/**
 * A palette read back from storage, checked: #rrggbb colours in lower case, each once, MIN_PALETTE to
 * MAX_PALETTE of them. Returns null when it is not a usable palette.
 */
export function tidyPalette(x: unknown): string[] | null {
  if (!Array.isArray(x)) return null;
  const out = [...new Set(x.filter((c): c is string => typeof c === 'string').map(c => c.toLowerCase()).filter(c => HEX.test(c)))];
  return out.length >= MIN_PALETTE ? out.slice(0, MAX_PALETTE) : null;
}

/** The colour after c in the palette, wrapping round; the palette's first colour for one not in it. */
export function nextCableColor(c: string, palette: readonly string[] = CABLE_COLORS) {
  return palette[(palette.indexOf(c.toLowerCase()) + 1) % palette.length];
}

/** Gives cable id the colour `color`. */
export function recolorCable(p: Patch, id: string, color: string): Patch {
  return { ...p, cables: p.cables.map(c => (c.id === id ? { ...c, color } : c)) };
}

/** A colour to add to a palette: the first default colour it lacks, or else an evenly spread new hue. */
export function newPaletteColor(palette: readonly string[]): string {
  const missing = CABLE_COLORS.find(c => !palette.includes(c));
  if (missing) return missing;
  // golden-angle hues spread well whatever is already there
  const h = (palette.length * 137.5) % 360;
  const f = (n: number) => { const k = (n + h / 30) % 12; return 0.55 - 0.35 * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return '#' + [0, 8, 4].map(n => Math.round(f(n) * 255).toString(16).padStart(2, '0')).join('');
}
