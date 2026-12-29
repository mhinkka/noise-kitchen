// The entries that begin a new instrument, in every menu of instruments: from the default template, or from another one.
import { moduleSummary } from '../../core/instrumentInfo';
import { isSameTemplate, type RackTemplate } from '../../core/rackTemplates';
import { BUILTIN_TEMPLATES, EMPTY_TEMPLATE } from '../../presets/templates';
import { deleteSaved } from '../deletions';
import type { MenuEntry } from '../menuLists';
import { defaultTemplate, ownTemplates, templateStore } from './templateStore';

/** What a new rack begins with, in words: "an empty rack", or the template by name. */
export const withRack = (t: RackTemplate) => (isSameTemplate(t, EMPTY_TEMPLATE) ? 'an empty rack' : `the template “${t.name}”`);
/** The same for the default one, in a tooltip. */
export const beginning = (t: RackTemplate) => withRack(t).replace('the template', 'your default template,');

/** One template to begin from. The default is badged; the user's own have a bin. */
const entryOf = (t: RackTemplate, chosen: RackTemplate, onNew: (t: RackTemplate) => void): MenuEntry => ({
  key: `template:${t.mine ? 'my:' : ''}${t.name}`, label: t.name, title: t.desc, tipTitle: t.name, modules: moduleSummary(t.patch), holdTip: true, markdown: true,
  badge: isSameTemplate(t, chosen) ? 'default' : undefined, onSelect: () => onNew(t),
  remove: t.mine ? { name: t.name, run: () => deleteSaved(templateStore, t.name) } : undefined,
});

/**
 * New instrument, and New from template. does: what the first does besides, for its tooltip; onNew begins with the template it is given;
 * onManage opens the dialog of templates, and onSave the same to save the rack; each is left out where there is no way to it. They are a group of their own, with a line under it.
 */
export function newEntries(does: string, onNew: (t: RackTemplate) => void, onManage?: () => void, onSave?: () => void): MenuEntry[] {
  const chosen = defaultTemplate(), own = ownTemplates(), entry = (t: RackTemplate) => entryOf(t, chosen, onNew);
  return [
    { key: 'new', label: 'New instrument', action: true, title: `${does} It begins with ${beginning(chosen)}.`, onSelect: () => onNew(chosen) },
    {
      kind: 'sub', key: 'new-from', label: 'New from template', sep: !onSave, title: 'Begins a new instrument with a rack made ready: one of your own templates, or one that comes with the app.',
      items: [
        ...(own.length ? [{ kind: 'head' as const, key: 'my-templates', label: 'My templates' }, ...own.map(entry), { kind: 'head' as const, key: 'app-templates', label: 'Built-in' }] : []),
        ...BUILTIN_TEMPLATES.map(entry),
        ...(onManage ? [{ key: 'templates', label: 'Rack templates…', apart: true, title: 'Choose the template that new instruments begin with, and rename, describe or delete your own.', onSelect: onManage }] : []),
      ],
    },
    ...(onSave ? [{ key: 'save-template', label: 'Save as template…', sep: true, title: 'Keeps this rack to begin new instruments from, with its modules, knobs and cables.', onSelect: onSave }] : []),
  ];
}
