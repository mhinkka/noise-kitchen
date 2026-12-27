// Module library files: reading and writing, checks on every entry, and the modules they make.
import { afterEach, describe, expect, it } from 'vitest';
import { groupOf } from '../../src/core/moduleGroups';
import { knobDef, libraryDef, libraryType, LIMITS, MODULE_LIBRARY_FORMAT, readModuleLibraryFile, writeModuleLibraryFile } from '../../src/core/moduleLibraryFile';
import { recheckTypes, sanitize } from '../../src/core/patch';
import { isPlaceholder } from '../../src/core/placeholder';
import { syntaxError } from '../../src/core/scriptCode';
import type { CustomType } from '../../src/core/types';
import { isKnownType, registerModule, unregisterModule } from '../../src/modules';
import { scriptedSpec } from '../../src/modules/scripted';
import { EXAMPLE_LIBRARY } from '../../src/scriptExamples';
import { jacksUsed, moduleFromScript, moduleOfPreset, withOwnIds } from '../../src/core/scriptModules';
import { readLibraryFile, writeLibraryFile } from '../../src/core/subLibraryFile';

const file = (modules: unknown[], extra: object = {}) => JSON.stringify({ format: MODULE_LIBRARY_FORMAT, version: 1, name: 'Test', modules, ...extra });
const good = { id: 'gain', name: 'gain', full: 'Gain', params: [{ id: 'g', label: 'Gain', min: 0, max: 2, def: 1 }], inputs: [{ id: 'in', label: 'In' }], outputs: [{ id: 'out', label: 'Out' }], code: 'class { process(i, o, k) {} }' };

describe('module library files', () => {
  it('read back what was written, the example library included', () => {
    const r = readModuleLibraryFile(writeModuleLibraryFile(EXAMPLE_LIBRARY))!;
    expect(r.skipped).toEqual([]);
    expect(r.library).toEqual(EXAMPLE_LIBRARY);
  });

  it('fill in what an entry leaves out: names in capitals, audio jacks, the full name as help', () => {
    const m = readModuleLibraryFile(file([good]))!.library.modules[0];
    expect(m.name).toBe('GAIN');
    expect(m.inputs[0].kind).toBe('audio');
    expect(m.doc.purpose).toBe('Gain');
  });

  it('skip entries that cannot work, saying why', () => {
    const r = readModuleLibraryFile(file([
      good,
      { ...good },                                     // same id again
      { ...good, id: 'Bad Id' },
      { ...good, id: 'nocode', code: '' },
      { ...good, id: 'noout', outputs: [] },
      { ...good, id: 'knobs', params: [{ id: 'x', min: 1, max: 0 }, { id: 'y' }, { id: 'y' }] },
    ]))!;
    expect(r.library.modules.map(m => m.id)).toEqual(['gain', 'knobs']);
    expect(r.library.modules[1].params.map(p => p.id)).toEqual(['y']);
    expect(r.skipped.length).toBe(6);
  });

  it('keep within the limits', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ id: `k${i}` }));
    const m = readModuleLibraryFile(file([{ ...good, params: many, inputs: many, outputs: many }]))!.library.modules[0];
    expect(m.params.length).toBe(LIMITS.params);
    expect(m.inputs.length).toBe(LIMITS.inputs);
    expect(m.outputs.length).toBe(LIMITS.outputs);
  });

  it('refuse other files and newer versions', () => {
    expect(readModuleLibraryFile('{')).toBeNull();
    expect(readModuleLibraryFile(JSON.stringify({ format: 'noise-kitchen-sub-patches', subs: [] }))).toBeNull();
    expect(readModuleLibraryFile(file([good], { version: 2 }))).toBeNull();
  });
});

describe('modules from libraries', () => {
  const lib = readModuleLibraryFile(file([{ ...good, family: 'fx' }]))!.library;
  const type = libraryType('Test', 'gain') as CustomType;
  afterEach(() => unregisterModule(type));

  it('get a type from the library and module names', () => {
    expect(libraryType('My Modules!', 'crush')).toBe('lib:my-modules/crush');
  });

  it('get a definition with their knobs, jacks and family', () => {
    const d = libraryDef('Test', lib.modules[0]);
    expect(d.type).toBe(type);
    expect(d.params[0]).toMatchObject({ id: 'g', min: 0, max: 2, def: 1 });
    expect(d.params[0].fmt!(1.234)).toBe('1.23');
    expect(knobDef({ id: 'p', label: 'P', min: 0, max: 1, def: 0.5, unit: '%' }).fmt!(0.5)).toBe('50%');
    expect(d.family).toBe('fx');
  });

  it('play once registered: a saved module of the type loads as itself, not a placeholder', () => {
    const saved = JSON.stringify({ modules: [{ id: 'm', type, params: { g: 1.5 } }], cables: [] });
    expect(isPlaceholder(sanitize(JSON.parse(saved))!.modules[0])).toBe(true);
    registerModule(scriptedSpec('Test', lib.modules[0]));
    expect(isKnownType(type)).toBe(true);
    expect(groupOf(type).id).toBe('fx');
    const p = sanitize(JSON.parse(saved))!;
    expect(p.modules[0]).toMatchObject({ type, params: { g: 1.5 } });
  });

  it('come back in a loaded rack when installed, and turn into placeholders when removed', () => {
    const rack = sanitize({ modules: [{ id: 'm', type, params: { g: 1.5 } }], cables: [] })!;
    expect(recheckTypes(rack)).toBe(rack); // nothing installed yet: nothing changes
    registerModule(scriptedSpec('Test', lib.modules[0]));
    const back = recheckTypes(rack);
    expect(back.modules[0]).toMatchObject({ type, params: { g: 1.5 } });
    unregisterModule(type);
    expect(isPlaceholder(recheckTypes(back).modules[0])).toBe(true);
  });
});

describe('making a module from a SCRIPT', () => {
  it('keeps knobs A–D at their settings and the jacks up to the last one patched', () => {
    const m = moduleFromScript('class { process() {} }', 'Fuzz 2', 'Fuzz pedal', { inputs: 2, outputs: 0, knobs: { a: 0.1, b: 0.2, c: 0.3, d: 0.4 } });
    expect(m.id).toBe('fuzz2');
    expect(m.name).toBe('FUZZ 2');
    expect(m.params.map(p => p.def)).toEqual([0.1, 0.2, 0.3, 0.4]);
    expect(m.inputs.map(p => p.id)).toEqual(['in1', 'in2']);
    expect(m.outputs.map(p => p.id)).toEqual(['out1']); // always at least one output
    // And it survives a library file
    const back = readModuleLibraryFile(writeModuleLibraryFile({ name: 'Mine', description: '', modules: [m] }))!;
    expect(back.skipped).toEqual([]);
    expect(back.library.modules[0]).toEqual(m);
  });

  it('gives the example library code that compiles', () => {
    for (const m of EXAMPLE_LIBRARY.modules) expect(syntaxError(m.code)).toBeNull();
  });
});

describe('saved scripts in a library', () => {
  it('get the jacks their code uses, or all where that cannot be told', () => {
    const code = (body: string) => `class { process(ins, outs, knobs) { ${body} } }`;
    expect(jacksUsed(code('outs[0][0] = ins[2][0]; // ins[3]'))).toEqual({ inputs: 3, outputs: 1 });
    expect(jacksUsed(code('outs[1].fill(1);'))).toEqual({ inputs: 0, outputs: 2 });
    expect(jacksUsed(code('for (const o of outs) o.fill(ins[0][0]);'))).toEqual({ inputs: 1, outputs: 4 });
    expect(jacksUsed('class { process(a, b) { b[0].set(a[0]); } }')).toEqual({ inputs: 4, outputs: 4 });
  });
  it('go into a file beside sub-patches or alone, and come back whole', () => {
    const saved = (name: string) => moduleOfPreset({ name, type: 'script', saved: '', state: { params: { a: 0.2 }, code: 'class { process(ins, outs) { outs[0].set(ins[0]); } }' } });
    const modules = withOwnIds([saved('Fuzz'), saved('fuzz!')]);
    expect(modules.map(m => m.id)).toEqual(['fuzz', 'fuzz2']);
    expect(modules[0]).toMatchObject({ name: 'FUZZ', params: expect.arrayContaining([expect.objectContaining({ id: 'a', def: 0.2 })]) });
    expect(readModuleLibraryFile(writeModuleLibraryFile({ name: 'L', description: '', modules }))).toEqual({ library: { name: 'L', description: '', modules }, skipped: [] });
    const both = readLibraryFile(writeLibraryFile({ name: 'L', description: '', subs: [], modules: [...modules, { ...modules[0], id: 'bad id' }] }))!;
    expect(both.modules).toEqual(modules);
    expect(both.skipped).toHaveLength(1);
  });
});
