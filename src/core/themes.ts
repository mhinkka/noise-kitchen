// The rules of themes: what a theme is, and how its colours become CSS variables. The themes themselves are in core/themes/, one file each.
// The styles name no colour themselves but use these, and canvases read them from the theme in use (ui/themes.ts). See decision 120.
import { MIXED_COLORS } from './themes/mixed';

/** A colour of a theme, by what it is for. */
export type ColorName = keyof typeof MIXED_COLORS;
/** All colours of a theme, each written as #rrggbb. */
export type ThemeColors = Readonly<Record<ColorName, string>>;

/** A look of the app. */
export interface Theme { id: string; name: string; colors: ThemeColors }

/** The look the app has until another is chosen: dark, with pale panels. */
export const MIXED: Theme = { id: 'mixed', name: 'Mixed', colors: MIXED_COLORS };

/** The CSS variable of a colour: panelTop is --panel-top. */
export const cssName = (name: string) => `--${name.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}`;

/** The colours of a theme as CSS variables with their values. */
export const cssColors = (t: Theme): [variable: string, color: string][] => Object.entries(t.colors).map(([name, color]) => [cssName(name), color]);

/** A colour of a theme (#rrggbb) let through by so much, from 0, clear, to 1, for drawing on a canvas. */
export const faded = (color: string, alpha: number) => color + Math.round(alpha * 255).toString(16).padStart(2, '0');
