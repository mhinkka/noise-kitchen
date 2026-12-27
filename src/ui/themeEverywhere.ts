// The colours of the theme for everything, if the user has ticked that in Settings: as another theme is chosen, by whatever way, and as it is ticked, its colours
// become those of modules and of new cables, tracks and sections, and all that the song has gets them too. The rules are in core/applyPalette.ts.
import { useEffect, useRef } from 'react';
import { familyColorsOf, withTheme } from '../core/applyPalette';
import type { Song } from '../core/song';
import { useLatest } from './hooks';
import { setSettings, useSettings } from './settings';
import { useTheme } from './themes';

/** Follows the theme for as long as the component shows. changeSong: changes the song as one undo step. A song opened later keeps its own colours. */
export function useThemeEverywhere(changeSong: (fn: (s: Song) => Song, label: string) => void) {
  const { themeEverywhere: on } = useSettings(), theme = useTheme(), change = useLatest(changeSong);
  const before = useRef({ on, theme });
  useEffect(() => {
    const was = before.current;
    before.current = { on, theme };
    if (!on || (was.on && was.theme === theme)) return;
    const { palettes } = theme;
    setSettings({ cablePalette: [...palettes.cables], trackPalette: [...palettes.cables], sectionPalette: [...palettes.sections], moduleColors: familyColorsOf(palettes), oneModuleColor: false });
    change.current(s => withTheme(s, palettes), `Gave everything the colours of ${theme.name}`);
  }, [on, theme, change]);
}
