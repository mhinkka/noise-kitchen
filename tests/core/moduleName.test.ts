// Names given to modules (SCRIPT): kept with the instrument, tidied when loaded, and shown instead of the type's name.
import { describe, expect, it } from 'vitest';
import { makeModule, sanitize } from '../../src/core/patch';
import { defOf, moduleName, specOf } from '../../src/core/subpatch';

const load = (m: object) => sanitize({ modules: [m], cables: [] })!.modules[0];

describe('module names', () => {
  it('are tidied: trimmed, in capitals, at most 12 letters', () => {
    expect(moduleName('  fuzz box ')).toBe('FUZZ BOX');
    expect(moduleName('a very long module name')).toBe('A VERY LONG ');
    expect(moduleName('   ')).toBe('');
  });

  it('are kept on a SCRIPT module when loaded, tidied', () => {
    expect(load({ ...makeModule('script', 's'), name: ' wobble ' }).name).toBe('WOBBLE');
  });

  it('are dropped when empty, not text, or on modules that cannot be named', () => {
    expect(load({ ...makeModule('script', 's'), name: '  ' }).name).toBeUndefined();
    expect(load({ ...makeModule('script', 's'), name: 42 }).name).toBeUndefined();
    expect(load({ ...makeModule('vcf', 'f'), name: 'FILTER' }).name).toBeUndefined();
  });

  it('show on the panel and in menus in place of the type name, which stays as the full name', () => {
    const plain = makeModule('script', 's'), named = { ...plain, name: 'WOBBLE' };
    expect(defOf(named).name).toBe('WOBBLE');
    expect(defOf(named).full).toBe(defOf(plain).full);
    expect(specOf(named).def.name).toBe('WOBBLE');
    expect(defOf(plain).name).toBe('SCRIPT');
  });

  it('give the panel the same definition each time, so it is not drawn again for nothing', () => {
    const a = { ...makeModule('script', 's'), name: 'WOBBLE' }, b = { ...a, params: { ...a.params } };
    expect(specOf(b)).toBe(specOf(a));
    expect(defOf(b)).toBe(defOf(a));
  });
});
