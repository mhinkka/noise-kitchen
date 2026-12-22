import { describe, expect, it } from 'vitest';
import { splitNext } from '../../../src/core/ai/nextSteps';

describe('the next steps at the end of an answer', () => {
  it('are taken out of the text, without list marks and quotes, each once and few', () => {
    expect(splitNext('Done.\n\n<next>\n- Add a bass line\n2. “Slow it down”\n808 drums instead\nAdd a bass line\nOne more\n</next>\n'))
      .toEqual({ text: 'Done.', next: ['Add a bass line', 'Slow it down', '808 drums instead'] });
    expect(splitNext('No steps here, a < b.')).toEqual({ text: 'No steps here, a < b.', next: [] });
  });

  it('never flash while the text is written', () => {
    const whole = 'Done.\n<next>\nAdd a bass line\n</next>';
    for (let n = 1; n <= whole.length; n++) expect('Done.\n'.startsWith(splitNext(whole.slice(0, n), true).text)).toBe(true);
  });

  it('leave out a line that was cut off, and one too long for a button', () => {
    expect(splitNext('Done.\n<next>\nAdd a bass line\nThen make the dr').next).toEqual(['Add a bass line']);
    expect(splitNext(`Done.<next>${'x'.repeat(200)}</next>`)).toEqual({ text: 'Done.', next: [] });
  });
});
