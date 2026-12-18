// Sub-patch library files: writing a library and reading it back, and refusing what is not one.
import { describe, expect, it } from 'vitest';
import { makeModule } from '../../src/core/patch';
import { LIBRARY_FORMAT, MAX_LIBRARY_NAME, readLibraryFile, samplesUsed, writeLibraryFile, type LibrarySub } from '../../src/core/subLibraryFile';
import { makeSub } from '../../src/core/subpatch';
import type { ModuleState } from '../../src/core/types';
import { voicePatch } from '../fixtures';

/** A sub-patch made from the voice patch's VCF and envelope, named name. */
function sub(name: string): LibrarySub {
  const m = makeSub(voicePatch(), ['vcf', 'env'], name, 's').modules.find(x => x.id === 's')!;
  return { name, module: m };
}

describe('sub-patch library files', () => {
  it('read back what was written', () => {
    const subs = [sub('FILTER'), sub('TONE')];
    const lib = readLibraryFile(writeLibraryFile({ name: 'Mine', description: 'Two filters', subs }))!;
    expect(lib.name).toBe('Mine');
    expect(lib.description).toBe('Two filters');
    expect(lib.subs.map(s => s.name)).toEqual(['FILTER', 'TONE']);
    expect(lib.subs[0].module.sub).toEqual(subs[0].module.sub);
  });

  it('leave out the rack-only settings of a sub-patch: bypass and MIDI mapping', () => {
    const s = sub('F');
    const text = writeLibraryFile({ name: 'L', description: '', subs: [{ ...s, module: { ...s.module, bypass: true, midi: { cutoff: { cc: 7, ch: 0 } } } as unknown as ModuleState }] });
    const m = readLibraryFile(text)!.subs[0].module;
    expect(m.bypass).toBeUndefined();
    expect(m.midi).toBeUndefined();
  });

  it('refuse text that is not a library file, or one from a newer app', () => {
    expect(readLibraryFile('not json')).toBeNull();
    expect(readLibraryFile(JSON.stringify({ format: 'noise-kitchen-instrument', subs: [] }))).toBeNull();
    expect(readLibraryFile(JSON.stringify({ format: LIBRARY_FORMAT, version: 99, subs: [] }))).toBeNull();
  });

  it('skip entries that are not sub-patches, and make clashing names unique', () => {
    const text = JSON.stringify({ format: LIBRARY_FORMAT, version: 1, name: 'x'.repeat(99), subs: [
      sub('DUP'), sub('DUP'), { name: 'VCO', module: makeModule('vco', 'v') }, { name: 'junk', module: 42 },
    ] });
    const lib = readLibraryFile(text)!;
    expect(lib.name.length).toBe(MAX_LIBRARY_NAME);
    expect(lib.subs.map(s => s.name)).toEqual(['DUP', 'DUP 2']);
  });

  it('name the uploaded samples used inside, but not the built-in ones', () => {
    const s = sub('S');
    const inner = s.module.sub!.patch;
    const withSamples = { ...s, module: { ...s.module, sub: { ...s.module.sub!, patch: { ...inner, modules: [
      ...inner.modules, { ...makeModule('sampler', 'a'), sample: 'up:1' }, { ...makeModule('sampler', 'b'), sample: 'kick' },
    ] } } } };
    expect(samplesUsed([withSamples], id => id === 'kick')).toEqual(['up:1']);
  });
});
