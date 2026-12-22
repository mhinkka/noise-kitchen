import { describe, expect, it } from 'vitest';
import type { ShownPart } from '../../../src/core/ai/conversation';
import { answerText, groupsOf, LONG_REMARK, runsOf, tookText, withTrackNames, workLine } from '../../../src/core/ai/workGroups';

const text = (t: string): ShownPart => ({ kind: 'text', text: t }), tool = (t: string): ShownPart => ({ kind: 'tool', text: t });
const change = (t: string, on?: string): ShownPart => ({ kind: 'change', text: t, on });
const shape = (parts: ShownPart[]) => groupsOf(parts).map(i => (i.kind === 'work' ? i.parts.map(p => p.text) : i.part.text));

describe('an answer in groups', () => {
  it('folds what was done and said on the way, and shows all that comes after', () => {
    expect(shape([text('Let me look.'), tool('Read the song'), text('Now the bass.'), change('Set it'), text('Done.'), { kind: 'note', text: 'Undo brings it back.' }]))
      .toEqual([['Let me look.', 'Read the song', 'Now the bass.', 'Set it'], 'Done.', 'Undo brings it back.']);
    expect(shape([text('Just an answer.')])).toEqual(['Just an answer.']);
    expect(shape([])).toEqual([]);
  });

  it('never folds a problem, a question that waits or a long remark, and folds an approval once answered', () => {
    const long = 'x'.repeat(LONG_REMARK + 1);
    expect(shape([tool('A'), { kind: 'note', text: 'Failed', problem: true }, tool('B'), text(long), tool('C'), { kind: 'approval', text: 'May I?' }]))
      .toEqual([['A'], 'Failed', ['B'], long, ['C'], 'May I?']);
    expect(shape([{ kind: 'approval', text: 'May I?', answer: 'yes' }, tool('Recorded')])).toEqual([['May I?', 'Recorded']]);
    // A short remark with nothing done around it is no work
    expect(shape([text('Hm.'), text(long), tool('A')])).toEqual(['Hm.', long, ['A']]);
  });

  it('keeps what the user sent in sight, between the work before and after it', () => {
    expect(shape([tool('A'), { kind: 'guidance', text: 'Softer' }, tool('B'), text('Done.')])).toEqual([['A'], 'Softer', ['B'], 'Done.']);
  });

  it('gathers changes in a row into one list', () => {
    expect(runsOf([change('a'), change('b'), text('t'), change('c')]).map(r => (r.kind === 'changes' ? r.list.length : r.kind))).toEqual([2, 'text', 1]);
  });
});

describe('the text of an answer to copy', () => {
  it('has what is in sight, as Markdown, without work, notes and guidance', () => {
    const long = `# Long\n${'x'.repeat(LONG_REMARK)}`;
    expect(answerText([
      { kind: 'text', text: 'Let me look.' }, { kind: 'tool', text: 'Read the song' }, { kind: 'text', text: long }, { kind: 'guidance', text: 'Softer' },
      { kind: 'tool', text: 'Read the song' }, { kind: 'text', text: '**Done.**\n' }, { kind: 'note', text: 'Stopped.' }, { kind: 'text', text: '- one' },
    ])).toBe(`${long}\n\n**Done.**\n\n- one`);
    expect(answerText([{ kind: 'note', text: 'Stopped.' }])).toBe('');
  });
});

describe('the line over the work', () => {
  it('says what was read and which tracks were changed', () => {
    expect(workLine([tool('Read the song')])).toBe('Read the song');
    expect(workLine([tool('Read the song'), tool('Read the song'), change('Added Pad', 'Pad')])).toBe('Added Pad · Read the song');
    expect(workLine([tool('A'), tool('B'), tool('C'), change('1', 'Bass'), change('2', 'Drums'), change('3', 'Bass')])).toBe('3 changes to Bass and Drums · A and 2 more steps');
    expect(workLine(['a', 'b', 'c', 'd', 'e'].map(n => change(n, n)))).toBe('5 changes to a, b, c and 2 more');
    expect(workLine(['a', 'b', 'c', 'd'].map(n => change(n, n)))).toBe('4 changes to a, b, c and d');
    expect(workLine([change('1'), change('2')])).toBe('2 changes');
    expect(workLine([change('Tempo'), change('2', 'Bass')])).toBe('2 changes to Bass and the song');
    expect(workLine([{ kind: 'approval', text: 'May I?', answer: 'no' }])).toBe('Asked for your yes');
  });

  it('knows tracks by the name they had, and times in words', () => {
    expect(withTrackNames([{ text: 'x', track: 't1' }, { text: 'y', track: 'gone' }, { text: 'z' }], id => (id === 't1' ? 'Bass' : undefined)))
      .toEqual([{ text: 'x', track: 't1', on: 'Bass' }, { text: 'y', track: 'gone' }, { text: 'z' }]);
    expect([tookText(300), tookText(12_400), tookText(60_000), tookText(83_000)]).toEqual(['', '12 s', '1 min', '1 min 23 s']);
  });
});
