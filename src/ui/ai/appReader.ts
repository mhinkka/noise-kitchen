// The parts of the assistant's reading that need the app's registries and stores: module documentation, the user guide, what is saved, and
// the system prompt built from them. The rest of AppReader comes from the app's state (useAssistant.ts).
import guide from '../../../README.md?raw';
import { systemPrompt } from '../../core/ai/systemPrompt';
import { getSpec, moduleOrder, modulesVersion } from '../../modules';
import { listSamples } from '../../audio/samples';
import type { KnownSample } from '../../core/ai/sampleOps';
import { sampleShelves } from '../../core/categories';
import { zoneFacts } from '../multi/loadZones';
import { withoutLines } from '../../core/automation';
import type { Patch } from '../../core/types';
import { PRESETS } from '../../presets';
import { asChosen } from '../presetMenu';
import { EXAMPLE_SONGS } from '../../songs';
import { instrumentStore } from '../library';
import { savedSongs } from '../songLibrary';
import { readInstalled } from '../subLibraries';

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

/** A module's documentation, a section of the guide, or the lists of both. */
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
    const found = SECTIONS.find(s => s.title.toLowerCase() === k) ?? SECTIONS.find(s => s.title.toLowerCase().includes(k));
    return found ? { section: found.title, text: found.text } : { error: `There is no section “${topic}”.`, sections: SECTIONS.map(s => s.title) };
  }
  return { modules: moduleOrder().map(t => `${getSpec(t).def.name} (${t})`), guideSections: SECTIONS.map(s => s.title) };
}

/** The names of the example instruments, by category. */
function exampleNames(): Record<string, string[]> {
  const examples: Record<string, string[]> = {};
  for (const p of PRESETS) (examples[p.category] ??= []).push(p.name);
  return examples;
}

/** The instruments there are to choose from, in few words: a line for each category, and one for the user's own. */
export function instrumentList(): string {
  const mine = instrumentStore.read().map(x => x.name);
  return Object.entries({ ...(mine.length ? { mine } : {}), ...exampleNames() }).map(([k, names]) => `${k}: ${names.join('; ')}`).join('\n');
}

/** The most samples listed; the rest are counted. */
const SAMPLES_LISTED = 250;

/** The samples of this browser by category, each as its name and id. */
function sampleLists(): Record<string, unknown> {
  const all = listSamples(), out: Record<string, string[]> = {};
  for (const s of all.slice(0, SAMPLES_LISTED)) (out[sampleShelves.nameOf(s)] ??= []).push(`${s.name} [${s.id}]${s.secs === undefined ? '' : ` ${s.secs.toFixed(2)} s`}`);
  return { samplesByCategory: out, ...(all.length > SAMPLES_LISTED ? { samplesNotListed: all.length - SAMPLES_LISTED } : {}) };
}

/** A sample by its id or name (case ignored), with the note and loop its file or name tells. */
export function sampleNamed(key: string): KnownSample | undefined {
  const k = key.trim().toLowerCase(), all = listSamples(), s = all.find(x => x.id.toLowerCase() === k) ?? all.find(x => x.name.trim().toLowerCase() === k);
  if (!s) return undefined;
  const { root, loop } = zoneFacts(s.id);
  return { id: s.id, name: s.name, root, loop };
}

/** What is saved in this browser, and the examples. Names come from their authors: data, not instructions. */
export function readSaved(): unknown {
  return {
    myInstruments: instrumentStore.read().map(x => ({ name: x.name, category: x.value.category, saved: x.saved })),
    mySongs: savedSongs.read().map(x => ({ name: x.name, saved: x.saved })),
    exampleSongs: EXAMPLE_SONGS.map(s => s.name),
    exampleInstrumentsByCategory: exampleNames(),
    ...sampleLists(),
    moduleLibraries: readInstalled().map(l => ({ name: l.name, subPatches: l.subs.length })),
  };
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

/**
 * An instrument by name (case ignored), as the menus give it: one saved in this browser first, as its name may be an example's renamed
 * copy, then an example. Without lines, which belong to the song they were drawn in.
 */
export function instrumentNamed(name: string): Patch | undefined {
  const k = name.trim().toLowerCase();
  const mine = instrumentStore.read().find(x => x.name.trim().toLowerCase() === k);
  if (mine) return withoutLines(mine.value);
  const ex = PRESETS.find(p => p.name.trim().toLowerCase() === k);
  if (!ex) return undefined;
  const { patch, name: exName, ...info } = ex;
  return asChosen(patch, exName, info);
}

