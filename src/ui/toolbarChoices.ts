// What the user chose for the toolbars, kept in the settings: the items pinned, and the toolbars that show all on several lines. Changed from
// the ⋯ menus and from Settings.
import { pinKey, type ToolbarId } from '../core/toolbars';
import { getSettings, setSettings } from './settings';

/** The list with an id added, or taken out if it was in. */
const toggled = (list: readonly string[], id: string) => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]);

/** Pins an item of a toolbar, or lets it go. */
export const togglePin = (bar: ToolbarId, item: string) => setSettings({ toolbarPins: toggled(getSettings().toolbarPins, pinKey(bar, item)) });

/** Makes a toolbar show everything, on as many lines as that takes, or keep to one line again. */
export const toggleLines = (bar: ToolbarId) => setSettings({ toolbarLines: toggled(getSettings().toolbarLines, bar) });
