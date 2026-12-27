// The colours of the kinds of modules, as chosen in Settings: hands them to the rules (core/moduleGroups.ts), which work out each module's own shade from
// them, and tells what shows modules to draw again. See decision 168.
import { useSyncExternalStore } from 'react';
import { setFamilyColors } from '../core/moduleGroups';
import { getSettings, subscribeSettings } from './settings';

/** What is chosen, as text, so that it is seen at once whether it has changed. */
const now = () => { const { moduleColors, oneModuleColor, moduleColor } = getSettings(); return oneModuleColor ? moduleColor : JSON.stringify(moduleColors); };

/** Puts the chosen colours in use, and any chosen later. Called once, before the app is drawn, and before anything else listens to the settings. */
export function startModuleColors() {
  const put = () => { const { moduleColors, oneModuleColor, moduleColor } = getSettings(); setFamilyColors(moduleColors, oneModuleColor ? moduleColor : undefined); };
  put();
  subscribeSettings(put);
}

/** For a component that shows modules: it draws again when their colours change. Gives something that differs when they do. */
export const useModuleColors = (): string => useSyncExternalStore(subscribeSettings, now);
