// What the assistant can look up about the app itself: the documentation of its modules, the user guide, and the system prompt made of them.
import guide from '../../README.md?raw';
import { systemPrompt } from '../core/ai/systemPrompt';
import { VIEW_GUIDES, type ViewGuide } from '../core/viewGuides';
import { getSpec, moduleOrder, modulesVersion } from '../modules';

/** The user guide's sections: each "## " heading with the text under it. */
const SECTIONS = guide.split(/\n(?=## )/).filter(s => s.startsWith('## ')).map(s => ({ title: s.slice(3, s.indexOf('\n')).trim(), text: s }));

/** A module type by its type, short name or full name, case ignored. */
export function moduleTypeOf(key: string) {
  const k = key.trim().toLowerCase();
  return moduleOrder().find(t => {
    const d = getSpec(t).def;
    return t.toLowerCase() === k || d.name.toLowerCase() === k || d.full.toLowerCase() === k;
  });
}

/** Labels for the ids of a module's knobs or jacks, with their help. */
const byLabel = (texts: Record<string, string>, defs: readonly { id: string; label: string }[]) =>
  Object.fromEntries(Object.entries(texts).map(([id, text]) => [defs.find(d => d.id === id)?.label || id, text]));

/** The guide of a view as the assistant reads it: its controls and shortcuts by name. */
const viewGuideText = (g: ViewGuide) => ({
  view: g.title, about: g.about, usage: g.usage,
  controls: Object.fromEntries(g.controls.map(x => [x.title, Object.fromEntries(x.entries.map(e => [e.name, e.text]))])),
  shortcuts: Object.fromEntries(g.keys.map(x => [x.title, x.entries.map(e => `${e.keys.join(' or ')}: ${e.does}`)])),
});

/** A module's documentation, a section of the guide, the guide of a view, or the lists of all. */
export function readDocs(module: string | null, topic: string | null): unknown {
  if (module) {
    const type = moduleTypeOf(module);
    if (!type) return { error: `There is no module “${module}”.`, modules: moduleOrder().map(t => getSpec(t).def.name) };
    const { def, doc } = getSpec(type);
    return {
      type, name: def.name, full: def.full, purpose: doc.purpose, about: doc.about,
      knobs: byLabel(doc.params, def.params), inputs: byLabel(doc.inputs, def.inputs), outputs: byLabel(doc.outputs, def.outputs),
      otherControls: doc.extra && Object.values(doc.extra).map(e => `${e.label}: ${e.text}`), usage: doc.usage, tips: doc.tips,
    };
  }
  if (topic) {
    const k = topic.trim().toLowerCase();
    const view = VIEW_GUIDES.find(g => g.title.toLowerCase() === k);
    if (view) return viewGuideText(view);
    const found = SECTIONS.find(s => s.title.toLowerCase() === k) ?? SECTIONS.find(s => s.title.toLowerCase().includes(k));
    return found ? { section: found.title, text: found.text } : { error: `There is no section “${topic}”.`, sections: SECTIONS.map(s => s.title), views: VIEW_GUIDES.map(g => g.title) };
  }
  return { modules: moduleOrder().map(t => `${getSpec(t).def.name} (${t})`), guideSections: SECTIONS.map(s => s.title), views: VIEW_GUIDES.map(g => g.title) };
}

/** The system prompt, made again only when modules are added or taken away (as SCRIPT modules can be), so that it stays cached. */
let prompt: { version: number; text: string } | null = null;
export function assistantPrompt(): string {
  const version = modulesVersion();
  if (prompt?.version !== version) {
    prompt = { version, text: systemPrompt(guide, moduleOrder().map(t => ({ type: t, name: getSpec(t).def.name, purpose: getSpec(t).doc.purpose }))) };
  }
  return prompt.text;
}
