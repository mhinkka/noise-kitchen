// Cable colours: the palette new cables take their colours from, and pure patch edits on a cable's
// colour. Each edit returns a new patch, so the app can hand it straight to its undo history.
import { CABLE_COLOR_NAMES, CABLE_COLORS, SECTION_COLOR_NAMES, SECTION_COLORS } from './cableColors';
import { THEME_COLOR_NAMES } from './themePalettes';
import type { Patch } from './types';

export { CABLE_COLOR_NAMES };

/** Fewest and most colours a palette can have. */
export const MIN_PALETTE = 1, MAX_PALETTE = 12;

const HEX = /^#[0-9a-f]{6}$/;

/** The names of all default colours, and of those the themes suggest. */
const NAMES = new Map<string, string>([...THEME_COLOR_NAMES, ...CABLE_COLORS.map((c, i) => [c, CABLE_COLOR_NAMES[i]] as const), ...SECTION_COLORS.map((c, i) => [c, SECTION_COLOR_NAMES[i]] as const)]);

/** A colour's name: the default ones and those of the themes by name, others as their #rrggbb code. */
export const cableColorName = (c: string) => NAMES.get(c.toLowerCase()) ?? c.toUpperCase();

/** The colour of text that can be read on a colour given as #rrggbb: white, or nearly black on a light one. */
export function textOn(color: string): string {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  // White needs a contrast of 3 at least, as large text does by the rules for accessible pages
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) >= 3 ? '#ffffff' : '#111214';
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

/** Gives cable id the colour `color`; the same patch if it has it already. */
export function recolorCable(p: Patch, id: string, color: string): Patch {
  if (p.cables.some(c => c.id === id && c.color === color)) return p;
  return { ...p, cables: p.cables.map(c => (c.id === id ? { ...c, color } : c)) };
}

/** A colour to add to a palette: the first default colour it lacks, or else an evenly spread new hue. defaults: the colours that kind of palette starts with. */
export function newPaletteColor(palette: readonly string[], defaults: readonly string[] = CABLE_COLORS): string {
  const missing = defaults.find(c => !palette.includes(c));
  if (missing) return missing;
  // golden-angle hues spread well whatever is already there
  const h = (palette.length * 137.5) % 360;
  const f = (n: number) => { const k = (n + h / 30) % 12; return 0.55 - 0.35 * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return '#' + [0, 8, 4].map(n => Math.round(f(n) * 255).toString(16).padStart(2, '0')).join('');
}
