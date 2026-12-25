// The theme in use, for what is drawn by hand: a canvas cannot read the variables the styles use.
import { MIXED, type ThemeColors } from '../core/themes';

/** The colours of the theme in use. Ask as you draw, and keep none of them, as the theme may change. */
export const colors = (): ThemeColors => MIXED.colors;
