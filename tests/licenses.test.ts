// The licences of the libraries built into the app: each must be one the app may use, and its text must be in the app.
import { describe, expect, it } from 'vitest';
import { librariesOf, licenseText } from '../tools/thirdPartyLicenses';

const libraries = librariesOf(process.cwd()), text = licenseText(process.cwd(), 'https://example.com/app');

describe('the licences of the libraries', () => {
  it('finds the libraries of the app and not those of its tools', () => {
    const names = libraries.map(l => l.name);
    expect(names).toEqual(expect.arrayContaining(['react', 'react-dom', '@codemirror/view', '@breezystack/lamejs', 'micromark']));
    expect(names).not.toContain('vitest');
  });

  // A new licence here needs a look at what it asks for before it is added
  it('knows every licence', () => {
    // Apache-2.0 asks for its text and any NOTICE file (none of these has one); the Unlicense asks for nothing
    expect(libraries.filter(l => !['MIT', 'ISC'].includes(l.license)).map(l => `${l.name}: ${l.license}`)).toEqual([
      '@anthropic-ai/sdk: Apache-2.0', '@breezystack/lamejs: LGPL-3.0', '@opentelemetry/api: Apache-2.0', 'fast-sha256: Unlicense']);
  });

  it('has the text of each, and of the GNU licences', () => {
    expect(libraries.filter(l => !l.text).map(l => l.name)).toEqual([]);
    for (const l of libraries) expect(text).toContain(l.text);
    expect(text).toContain('GNU LESSER GENERAL PUBLIC LICENSE');
    expect(text).toContain('How to Apply These Terms to Your New Programs');
  });

  it('has the licence of the app itself, and what it says of the works made with it', () => {
    expect(text).toContain('GNU AFFERO GENERAL PUBLIC LICENSE');
    expect(text).toContain('what you make with Noise Kitchen is yours');
  });

  it('keeps every text apart from the Markdown around it', () => {
    expect(text.match(/^~~~~~~$/gm)!.length).toBe(2 * (libraries.length + 4));
  });
});
