// Templates for racks: what they keep, which one is the default, and that they are no instruments.
import { beforeEach, describe, expect, it } from 'vitest';
import { withInfo } from '../../src/core/instrumentInfo';
import { sanitize } from '../../src/core/patch';
import { asTemplate, tidyTemplateRef } from '../../src/core/rackTemplates';
import { recordedThrough } from '../../src/core/recordingRoute';
import { PRESETS } from '../../src/presets';
import { BUILTIN_TEMPLATES } from '../../src/presets/templates';
import { deleteSaved, onDeletion, type Deletion } from '../../src/ui/deletions';
import { readLibrary } from '../../src/ui/library';
import { instrumentChoices } from '../../src/ui/presetMenu';
import { setSettings } from '../../src/ui/settings';
import { sampleHolders } from '../../src/ui/samples/sampleHolders';
import { songEnginePatch, songFromPatch } from '../../src/core/song';
import { newEntries } from '../../src/ui/templates/templateMenu';
import { defaultTemplate, editTemplate, ownTemplates, setDefaultTemplate, templateStore } from '../../src/ui/templates/templateStore';
import { voicePatch } from '../fixtures';

let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  globalThis.localStorage = {
    getItem: k => store.get(k) ?? null, setItem: (k, v) => void store.set(k, String(v)), removeItem: k => void store.delete(k),
    clear: () => store.clear(), key: i => [...store.keys()][i] ?? null, get length() { return store.size; },
  } as Storage;
  setSettings({ rackTemplate: undefined });
});

const named = () => ({ ...withInfo(voicePatch(), { name: 'Fat bass', desc: 'Deep', category: 'Bass', gm: 39 }), builtin: 'Fat bass' });
const mine = (name: string) => ({ name, mine: true });

describe('a rack template', () => {
  it('keeps the modules and cables, and nothing that tells of the instrument it was', () => {
    const { modules, cables } = voicePatch();
    expect(asTemplate(named())).toEqual({ ...asTemplate(voicePatch()), modules, cables });
    for (const k of ['name', 'desc', 'category', 'gm', 'builtin']) expect(asTemplate(named())).not.toHaveProperty(k);
  });

  it('is saved apart from the instruments, and never listed among them', () => {
    templateStore.save('My start', named());
    expect(ownTemplates()[0]).toMatchObject(mine('My start'));
    expect(ownTemplates()[0].patch).toEqual(asTemplate(named()));
    expect(readLibrary()).toEqual([]);
    expect(instrumentChoices(() => {}).some(c => c.name === 'My start')).toBe(false);
    expect(PRESETS.some(p => BUILTIN_TEMPLATES.some(t => t.patch === p.patch))).toBe(false);
  });

  it('has a description of its own, which an instrument made from it does not get', () => {
    templateStore.save('My start', named(), 'Add a **filter**');
    expect(ownTemplates()[0].desc).toBe('Add a **filter**');
    expect(ownTemplates()[0].patch).not.toHaveProperty('desc');
    expect(editTemplate('My start', 'My start', 'Add an LFO')).toBe(true);
    expect(ownTemplates()[0]).toMatchObject({ name: 'My start', desc: 'Add an LFO' });
    const from = newEntries('', () => {})[1];
    if (from.kind !== 'sub') throw new Error('not the entries expected');
    const own = from.items.find(e => e.key === 'template:my:My start');
    expect(own).toMatchObject({ title: 'Add an LFO', markdown: true });
    expect(own && 'modules' in own && own.modules?.length).toBeGreaterThan(0);
    editTemplate('My start', 'My start', ' ');
    expect(ownTemplates()[0]).not.toHaveProperty('desc');
  });

  it('of the app takes the recordings of its track where it says so', () => {
    const through = BUILTIN_TEMPLATES.filter(t => recordedThrough(songEnginePatch(songFromPatch(sanitize(t.patch)!))).size);
    expect(through.map(t => t.name)).toEqual(['Recording effects']);
  });

  it('holds on to the samples it plays', () => {
    templateStore.save('Sampled', { modules: [{ id: 'a', type: 'sampler', params: {}, sample: 'kept' }], cables: [] });
    expect(sampleHolders(songFromPatch(voicePatch())).find(h => h.ids.has('kept'))?.where).toBe('Rack template “Sampled”');
  });
});

describe('the default template', () => {
  it('is the empty one until another is chosen, and again while that one is gone', () => {
    expect(defaultTemplate().name).toBe('Empty');
    templateStore.save('My start', named());
    setDefaultTemplate(mine('My start'));
    expect(defaultTemplate().patch.modules.length).toBe(voicePatch().modules.length);
    let done: Deletion | null = null;
    const stop = onDeletion(d => { done = d; });
    deleteSaved(templateStore, 'My start');
    stop();
    expect(defaultTemplate().name).toBe('Empty');
    done!.undo();
    expect(defaultTemplate().name).toBe('My start');
  });

  it('tells your own from a built-in one of the same name, and stays with one that is renamed', () => {
    templateStore.save('Voice', { modules: [], cables: [] });
    setDefaultTemplate({ name: 'Voice', mine: false });
    expect(defaultTemplate().patch.modules.length).toBeGreaterThan(3);
    setDefaultTemplate(mine('Voice'));
    expect(defaultTemplate().patch.modules).toEqual([]);
    expect(editTemplate('Voice', 'Bare', '')).toBe(true);
    expect(defaultTemplate()).toMatchObject(mine('Bare'));
    templateStore.save('Other', named());
    expect(editTemplate('Other', 'bare', '')).toBe(false);
    expect(ownTemplates().map(t => t.name)).toEqual(['Other', 'Bare']);
  });

  it('is what New instrument begins with, by name in its tooltip and marked in the list', () => {
    setDefaultTemplate({ name: 'Drums', mine: false });
    const begun: string[] = [], [first, from] = newEntries('Empties it.', t => begun.push(t.name));
    if (first.kind === 'sub' || first.kind === 'head' || from.kind !== 'sub') throw new Error('not the entries expected');
    first.onSelect();
    expect(begun).toEqual(['Drums']);
    expect(first.title).toContain('“Drums”');
    expect(from.items.filter(e => 'badge' in e && e.badge).map(e => e.key)).toEqual(['template:Drums']);
  });

  it('is read back from the settings only when it names one', () => {
    expect([undefined, 3, {}, { name: ' ' }].map(tidyTemplateRef)).toEqual([undefined, undefined, undefined, undefined]);
    expect(tidyTemplateRef({ name: 'A', mine: 1 })).toEqual(mine('A'));
  });
});

describe('the built-in templates', () => {
  it('load unchanged, and reach AUDIO from every module, but for the empty one', () => {
    for (const { name, patch } of BUILTIN_TEMPLATES.slice(1)) {
      expect(sanitize(JSON.parse(JSON.stringify(patch))), name).toEqual(patch);
      const reach = new Set(patch.modules.filter(m => m.type === 'audio').map(m => m.id));
      for (let n = -1; n !== reach.size;) { n = reach.size; for (const c of patch.cables) if (reach.has(c.to.m)) reach.add(c.from.m); }
      expect(reach.size, name).toBe(patch.modules.length);
    }
  });
});
