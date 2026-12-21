import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { assistantPrompt, readDocs, readSaved } from '../../../src/ui/ai/appReader';

beforeEach(() => {
  const kept = new Map<string, string>();
  globalThis.localStorage = {
    getItem: k => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: k => { kept.delete(k); },
    clear: () => kept.clear(), key: i => [...kept.keys()][i] ?? null, get length() { return kept.size; },
  } as Storage;
});
afterEach(() => { delete (globalThis as { localStorage?: Storage }).localStorage; });

describe('what the assistant reads of the app', () => {
  it('finds a module’s documentation by type or name, with its knobs by label', () => {
    const d = readDocs('vcf', null) as { name: string; knobs: Record<string, string> };
    expect(d.name).toBe('VCF');
    expect(Object.keys(d.knobs)).toContain('Cutoff');
    expect(readDocs('Vcf', null)).toEqual(d);
    expect(readDocs('nothing', null)).toMatchObject({ error: expect.stringMatching(/no module/) });
  });
  it('finds a section of the user guide by its heading', () => {
    expect(readDocs(null, 'getting started')).toMatchObject({ section: 'Getting started', text: expect.stringMatching(/^## Getting started/) });
    expect(readDocs(null, null)).toMatchObject({ guideSections: expect.arrayContaining(['Features', 'Modules']) });
  });
  it('lists what is saved and the examples', () => {
    expect(readSaved()).toMatchObject({ mySongs: [], myInstruments: [], exampleSongs: expect.arrayContaining(['Greensleeves']) });
  });
  it('gives the same system prompt every time, with the guide and every module', () => {
    const p = assistantPrompt();
    expect(p).toBe(assistantPrompt());
    expect(p).toContain('## Getting started');
    expect(p).toContain('VCF (vcf):');
  });
});
