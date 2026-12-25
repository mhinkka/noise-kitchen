// The theme in use: writes its colours on the page as the CSS variables the styles read, and gives them to what is drawn by hand, as a canvas cannot read
// variables. Which one is a setting. The rules and the themes are in core/themes.ts.
import { useSyncExternalStore } from 'react';
import { colorVariables, readable, styleVariables, themeOf, type Theme, type ThemeColors } from '../core/themes';
import { getSettings, subscribeSettings } from './settings';

/** The theme in use. */
export const currentTheme = (): Theme => themeOf(getSettings().theme);

/** The colours of the theme in use. Ask as you draw, and keep none of them, as the theme may change. */
export const colors = (): ThemeColors => currentTheme().colors;

/** The theme in use, for a component that draws with it: it draws again when another is chosen. */
export const useTheme = (): Theme => useSyncExternalStore(subscribeSettings, currentTheme);

/** The colour of a heading in a menu or palette: that of its category or module group, as text on this theme. The heading itself reads it as --hc. */
export const headingColor = (color: string | undefined, t: Theme) => (color ? { '--hc': readable(color, t.colors.menu) } as React.CSSProperties : undefined);

/** The <meta> that tells a phone the colour of the bar around the page. */
function barColor(): HTMLMetaElement {
  const found = document.querySelector<HTMLMetaElement>('meta[name=theme-color]');
  if (found) return found;
  const made = document.createElement('meta');
  made.name = 'theme-color';
  return document.head.appendChild(made);
}

/** Puts a theme on the page. The id goes in data-look: data-theme is claude.ai's, on the page around the artifact. */
function wear(t: Theme, decorated: boolean) {
  const root = document.documentElement;
  for (const [name, value] of [...colorVariables(t), ...styleVariables(t, decorated)]) root.style.setProperty(name, value);
  root.style.colorScheme = t.dark ? 'dark' : 'light';
  root.dataset.look = t.id;
  barColor().content = t.colors.bar;
}

/** Puts the chosen theme on the page, and any chosen later. Called once, before the app is drawn. */
export function startThemes() {
  let worn: Theme | undefined, decorated: boolean | undefined;
  const dress = () => {
    const t = currentTheme(), { decorations } = getSettings();
    if (t !== worn || decorations !== decorated) wear(worn = t, decorated = decorations);
  };
  dress();
  subscribeSettings(dress);
}
