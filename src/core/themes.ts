// The rules of themes: what a theme is, and how its colours become CSS variables. The themes themselves are in core/themes/, one file each.
// The styles name no colour themselves but use these, and canvases read them from the theme in use (ui/themes.ts). See decisions 120 and 121.
import { DARK_COLORS } from './themes/dark';
import { LIGHT_COLORS } from './themes/light';
import { MIXED_COLORS } from './themes/mixed';

/** A colour of a theme, by what it is for. */
export type ColorName = keyof typeof MIXED_COLORS;
/** All colours of a theme, each written as #rrggbb. */
export type ThemeColors = Readonly<Record<ColorName, string>>;
/** The themes, by the name kept in the settings. */
export type ThemeId = 'dark' | 'mixed' | 'light';

/** A look of the app. */
export interface Theme {
  id: ThemeId; name: string;
  /** What it looks like, in a few words. */
  about: string;
  /** Whether light text is on a dark ground: for scrollbars, lists and other things the browser draws. */
  dark: boolean;
  colors: ThemeColors;
  /** The shadow under menus, dialogs and what is being dragged, #rrggbbaa: as strong as it must be to show on this ground. */
  cast: string;
}

/** The look the app has until another is chosen: dark, with pale panels. */
export const MIXED: Theme = { id: 'mixed', name: 'Mixed', about: 'Dark, with pale module panels.', dark: true, colors: MIXED_COLORS, cast: '#000000bb' };

/** Every theme, in the order they are offered. */
export const THEMES: readonly Theme[] = [
  { id: 'dark', name: 'Dark', about: 'Dark all over, module panels too.', dark: true, colors: DARK_COLORS, cast: '#000000bb' },
  MIXED,
  { id: 'light', name: 'Light', about: 'White and near white.', dark: false, colors: LIGHT_COLORS, cast: '#2a2f3a4d' },
];

/** The theme of an id read back, or Mixed for what is none. */
export const themeOf = (id: unknown): Theme => THEMES.find(t => t.id === id) ?? MIXED;

/** The CSS variable of a colour: panelTop is --panel-top. */
export const cssName = (name: string) => `--${name.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}`;

/** A theme as CSS variables with their values. */
export const cssVariables = (t: Theme): [variable: string, value: string][] => [...Object.entries(t.colors).map(([name, color]): [string, string] => [cssName(name), color]), ['--cast', t.cast]];

/** A colour of a theme (#rrggbb) let through by so much, from 0, clear, to 1, for drawing on a canvas. */
export const faded = (color: string, alpha: number) => color + Math.round(alpha * 255).toString(16).padStart(2, '0');

/** Red, green and blue, 0 to 255, of a colour written as #rrggbb or, as categories have them, hsl(210 50% 60%). */
function channels(color: string): number[] {
  const hsl = /^hsl\((\d+) (\d+)% (\d+)%\)$/.exec(color);
  if (!hsl) return [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  const [h, s, l] = [+hsl[1] / 30, +hsl[2] / 100, +hsl[3] / 100], width = s * Math.min(l, 1 - l);
  return [0, 8, 4].map(n => { const k = (n + h) % 12; return Math.round(255 * (l - width * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); });
}
/** How light a colour (#rrggbb) is to the eye, from 0 to 1 (WCAG's relative luminance). */
const luminance = (color: string) => {
  const [r, g, b] = channels(color).map(v => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** The contrast of two colours, from 1, none, to 21, black on white. Text needs 4.5 to be easy to read, and a mark or an icon 3. */
export function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

/** A colour that a module or category brings, made darker or lighter until it can be read as text on this ground; as it is where it can be already. */
export function readable(color: string, ground: string, enough = 4.5): string {
  const to = luminance(ground) > 0.18 ? 0 : 255, from = channels(color);
  for (let k = 0; k <= 1; k += 0.05) {
    const mixed = `#${from.map(v => Math.round(v + (to - v) * k).toString(16).padStart(2, '0')).join('')}`;
    if (contrast(mixed, ground) >= enough) return k ? mixed : color;
  }
  return to ? '#ffffff' : '#000000';
}
