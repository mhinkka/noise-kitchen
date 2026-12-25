// The rules of themes: what a theme is, and how its colours become CSS variables. The themes themselves are in core/themes/, one file each.
// The styles name no colour themselves but use these, and canvases read them from the theme in use (ui/themes.ts). See decisions 120 and 121.
import { SYNTHWAVE_DECORATION } from './decorations/synthwave';
import { SUMMER_DECORATION } from './decorations/summer';
import { AUTUMN_DECORATION } from './decorations/autumn';
import { WINTER_DECORATION } from './decorations/winter';
import { CHRISTMAS_DECORATION } from './decorations/christmas';
import { HALLOWEEN_DECORATION } from './decorations/halloween';
import { SEVENTIES_DECORATION } from './decorations/seventies';
import { cssImage, type Decoration } from './decorations/drawing';
import { palettesOf, PLAIN_PALETTES, type ThemePalettes } from './themePalettes';
import { DARK_COLORS } from './themes/dark';
import { LIGHT_COLORS } from './themes/light';
import { MIXED_COLORS } from './themes/mixed';
import { SYNTHWAVE_COLORS } from './themes/synthwave';
import { SUMMER_COLORS } from './themes/summer';
import { AUTUMN_COLORS } from './themes/autumn';
import { WINTER_COLORS } from './themes/winter';
import { CHRISTMAS_COLORS } from './themes/christmas';
import { HALLOWEEN_COLORS } from './themes/halloween';
import { CONTRAST_COLORS } from './themes/contrast';
import { SEVENTIES_COLORS } from './themes/seventies';
import { PHOSPHOR_COLORS } from './themes/phosphor';

/** A colour of a theme, by what it is for. */
export type ColorName = keyof typeof MIXED_COLORS;
/** All colours of a theme, each written as #rrggbb. */
export type ThemeColors = Readonly<Record<ColorName, string>>;
/** The themes, by the name kept in the settings. */
export type ThemeId = 'dark' | 'mixed' | 'light' | 'synthwave' | 'summer' | 'autumn' | 'winter' | 'christmas' | 'halloween' | 'contrast' | 'seventies' | 'phosphor';

/** What a theme changes besides colours. Never fonts, or the sizes of anything (docs/themes-plan.md, decision 6). */
export interface ThemeStyle {
  /** The shadow under menus, dialogs and what is being dragged, #rrggbbaa: as strong as it must be to show on this ground. */
  cast: string;
  /** How round corners are: 1 as in Mixed, 0 for none. */
  round: number;
  /** How far lights shine: 1 as in Mixed. Above it, the coloured strip at the top of each module shines too. */
  glow: number;
  /** What lies over the colour of the panels, as a CSS image, or none. */
  surface: string;
}

/** A look of the app. */
export interface Theme {
  id: ThemeId; name: string;
  /** What it looks like, in a few words. */
  about: string;
  /** Whether light text is on a dark ground: for scrollbars, lists and other things the browser draws. */
  dark: boolean;
  colors: ThemeColors;
  style: ThemeStyle;
  /** The colours for cables, tracks and sections that suit it, which the user can take into use. */
  palettes: ThemePalettes;
  /** Its pictures, for a theme that has any. The user can turn them off. */
  decoration?: Decoration;
}

/** The style of Mixed, and of the themes that say nothing else. */
const PLAIN: ThemeStyle = { cast: '#000000bb', round: 1, glow: 1, surface: 'none' };

/** The look the app has until another is chosen: dark, with pale panels. */
export const MIXED: Theme = { id: 'mixed', name: 'Mixed', about: 'Dark, with pale module panels.', dark: true, colors: MIXED_COLORS, style: PLAIN, palettes: PLAIN_PALETTES };

/** Every theme, in the order they are offered. */
export const THEMES: readonly Theme[] = [
  { id: 'dark', name: 'Dark', about: 'Dark all over, module panels too.', dark: true, colors: DARK_COLORS, style: PLAIN, palettes: PLAIN_PALETTES },
  MIXED,
  { id: 'light', name: 'Light', about: 'White and near white.', dark: false, colors: LIGHT_COLORS, style: { ...PLAIN, cast: '#2a2f3a4d' }, palettes: PLAIN_PALETTES },
  { id: 'contrast', name: 'High contrast', about: 'Black, white and yellow, with clear borders.', dark: true, colors: CONTRAST_COLORS, style: { cast: '#000000', round: 0.6, glow: 0, surface: 'linear-gradient(90deg,#8c8c8c 0 1px,transparent 1px calc(100% - 1px),#8c8c8c calc(100% - 1px))' }, palettes: palettesOf('contrast') },
  {
    id: 'synthwave', name: 'Synthwave', about: 'Violet, neon pink and cyan at sunset.', dark: true, colors: SYNTHWAVE_COLORS, decoration: SYNTHWAVE_DECORATION, palettes: palettesOf('synthwave'),
    style: { cast: '#050010cc', round: 0.6, glow: 1.8, surface: 'linear-gradient(180deg,#ff5cc81f,transparent 30%)' },
  },
  {
    id: 'summer', name: 'Summer afternoon', about: 'Cream, honey and low sunlight.', dark: false, colors: SUMMER_COLORS, decoration: SUMMER_DECORATION, palettes: palettesOf('summer'),
    style: { cast: '#6b3d1659', round: 1.6, glow: 1, surface: 'linear-gradient(215deg,#ffffffb3,transparent 45%)' },
  },
  {
    id: 'autumn', name: 'Misty Autumn', about: 'Gray fog, bare trees and the last leaves.', dark: false, colors: AUTUMN_COLORS, decoration: AUTUMN_DECORATION, palettes: palettesOf('autumn'),
    style: { cast: '#1d1f1f59', round: 1, glow: 0.7, surface: 'linear-gradient(180deg,#ffffff40,transparent 55%)' },
  },
  {
    id: 'winter', name: 'Winter day', about: 'Snow, ice and a pale sun.', dark: false, colors: WINTER_COLORS, decoration: WINTER_DECORATION, palettes: palettesOf('winter'),
    style: { cast: '#1b3a5952', round: 1.2, glow: 1, surface: 'linear-gradient(115deg,transparent 20%,#ffffff99 32%,transparent 40%,transparent 56%,#ffffff80 64%,transparent 72%)' },
  },
  {
    id: 'christmas', name: 'Christmas', about: 'Fir green and gold, with lights and baubles.', dark: true, colors: CHRISTMAS_COLORS, decoration: CHRISTMAS_DECORATION, palettes: palettesOf('christmas'),
    style: { cast: '#000000bb', round: 1.3, glow: 1.2, surface: 'none' },
  },
  {
    id: 'halloween', name: 'Halloween', about: 'A dark night, lit by pumpkins.', dark: true, colors: HALLOWEEN_COLORS, decoration: HALLOWEEN_DECORATION, palettes: palettesOf('halloween'),
    style: { cast: '#000000cc', round: 1, glow: 1.4, surface: 'none' },
  },
  {
    id: 'seventies', name: 'Seventies', about: 'Walnut, cream and orange.', dark: true, colors: SEVENTIES_COLORS, decoration: SEVENTIES_DECORATION, palettes: palettesOf('seventies'),
    style: { cast: '#000000bb', round: 1.5, glow: 0.8, surface: 'none' },
  },
  {
    id: 'phosphor', name: 'Phosphor', about: 'Green on black, as an old computer screen.', dark: true, colors: PHOSPHOR_COLORS, palettes: palettesOf('phosphor'),
    style: { cast: '#000000dd', round: 0, glow: 1.6, surface: 'repeating-linear-gradient(0deg,#00000040 0 1px,transparent 1px 3px)' },
  },
];

/** The theme of an id read back, or Mixed for what is none. */
export const themeOf = (id: unknown): Theme => THEMES.find(t => t.id === id) ?? MIXED;

/** The CSS variable of a colour: panelTop is --panel-top. */
export const cssName = (name: string) => `--${name.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}`;

/** A CSS variable with its value. */
export type CssVariable = [variable: string, value: string];

/** The colours of a theme as CSS variables. */
export const colorVariables = (t: Theme) => Object.entries(t.colors).map(([name, color]): CssVariable => [cssName(name), color]);

/** What else a theme sets as CSS variables: its style, and its pictures if the user wants to see them. */
export function styleVariables({ style, decoration }: Theme, decorated: boolean): CssVariable[] {
  const seen = decorated ? decoration : undefined, image = (svg?: string) => (svg ? cssImage(svg) : 'none');
  return [
    ['--cast', style.cast], ['--corner', String(style.round)], ['--glow', String(style.glow)], ['--surface', style.surface],
    ['--deco-rack', image(seen?.rack)], ['--deco-corner', image(seen?.corner)], ['--deco-small', image(seen?.small)],
  ];
}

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
