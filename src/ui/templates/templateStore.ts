// The templates for racks (core/rackTemplates.ts) there are to choose from: the user's own, saved in this browser, and those that come with
// the app; and which of them is the default, a setting.
import { asTemplate, isSameTemplate, type RackTemplate, type TemplateRef } from '../../core/rackTemplates';
import { sanitize } from '../../core/patch';
import type { Patch } from '../../core/types';
import { BUILTIN_TEMPLATES, EMPTY_TEMPLATE } from '../../presets/templates';
import { SavedStore } from '../savedStore';
import { getSettings, setSettings } from '../settings';

/** Keeps racks without what tells of one instrument. */
class TemplateStore extends SavedStore<Patch> {
  save(name: string, p: Patch) { return super.save(name, asTemplate(p)); }
}

/** The user's own templates, saved in this browser. */
export const templateStore = new TemplateStore('modsynth.templates.v1', 'patch', x => { const p = sanitize(x); return p && asTemplate(p); });

/** The user's own, newest first. */
export const ownTemplates = (): RackTemplate[] => templateStore.read().map(x => ({ name: x.name, mine: true, patch: x.value }));

/** The template that new instruments begin with. If the one chosen is gone, that is the empty one; when Undo brings it back, it is the default again. */
export function defaultTemplate(): RackTemplate {
  const ref = getSettings().rackTemplate;
  return (ref && (ref.mine ? ownTemplates() : BUILTIN_TEMPLATES).find(t => isSameTemplate(t, ref))) || EMPTY_TEMPLATE;
}

/** Makes a template the one that new instruments begin with. */
export const setDefaultTemplate = ({ name, mine }: TemplateRef) => setSettings({ rackTemplate: { name, mine } });

/** Gives one of the user's own another name, by which it stays the default if it was; false if that name is taken or the browser would not store it. */
export function renameTemplate(name: string, to: string): boolean {
  const was = isSameTemplate(defaultTemplate(), { name, mine: true });
  if (!templateStore.rename(name, to)) return false;
  if (was) setDefaultTemplate({ name: to.trim(), mine: true });
  return true;
}
