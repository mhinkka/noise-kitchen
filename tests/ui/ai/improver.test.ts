import { describe, expect, it } from 'vitest';
import { makeModule } from '../../../src/core/patch';
import { songFromPatch } from '../../../src/core/song';
import type { EditRule } from '../../../src/core/ai/keepRule';
import type { ErrandStep } from '../../../src/ui/ai/assistantLoop';
import { SongImprover, type Improvement } from '../../../src/ui/ai/improver';

const tune = () => songFromPatch({ name: 'Keys', modules: [makeModule('keys', 'k')], cables: [] });
const how: Improvement = { file: 'midi', level: 'sounds', wish: ' Jarre  composition ', tracks: [{ gm: 1, byHand: false }], savedAs: 'Tune (original)' };

/** An improver of an app that shows the song opened after some draws. */
function improver(draws: number, running = false) {
  const before = tune(), opened = tune(), log: string[] = [], ran: ErrandStep[] = [], rules: EditRule[] = [];
  let drawn = 0;
  const it = new SongImprover({
    loop: { running, run: async steps => { log.push('run'); ran.push(...steps); } },
    editor: { begin: r => { log.push('begin'); rules.push(r); } },
    song: () => (drawn >= draws ? opened : before), rendered: async () => { drawn++; }, instruments: () => 'Bass: Fat bass', samples: async () => ['“x”: 0.1 s, no clear note'],
  });
  return { it, opened, log, ran, rules };
}

describe('improving a song from a MIDI file', () => {
  it('waits for the song to be there, locks it under the rule, and then runs the passes', async () => {
    const { it: i, opened, log, ran, rules } = improver(2);
    await i.improve(opened, how);
    expect(log).toEqual(['begin', 'run']);
    expect(ran.map(s => s.shown)).toEqual(['Modify this song from a MIDI file: Jarre composition. First the sounds (1 of 2).', 'Now the mix and movement (2 of 2).']);
    expect(ran[0].sent()).toContain(opened.tracks[0].id);
    expect(ran[0].closing).toBeUndefined();
    expect(ran[1].closing).toContain('“Tune (original)”');
    expect(rules[0]({ ...opened }).desc).toContain('Jarre composition');
  });

  it('works on the song at hand at once, with what was measured of its samples', async () => {
    const { it: i, opened, ran } = improver(0);
    await i.improve(opened, { file: 'song', level: 'sounds', wish: '', tracks: [{ byHand: true }] });
    expect(ran[0].shown).toBe('Modify this song. First the sounds (1 of 2).');
    expect(ran[0].sent()).toContain('no clear note');
    expect(ran[1].closing).toMatch(/^Undo brings back the song as it was before this/);
  });

  it('leaves alone a song that never came, and does not start beside another answer', async () => {
    for (const x of [improver(100), improver(0, true)]) {
      await x.it.improve(x.opened, how);
      expect(x.log).toEqual([]);
    }
  });
});
