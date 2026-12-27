import { describe, expect, it } from 'vitest';
import type { ShownEntry } from '../../../src/core/ai/conversation';
import { ANALYSIS_TOOL } from '../../../src/core/ai/analysisTool';
import { BOUNCE_TOOL } from '../../../src/core/ai/bounceTool';
import { MATCH_TOOL } from '../../../src/core/ai/matchTool';
import { MEASURE_TOOL } from '../../../src/core/ai/measureTool';
import { EDIT_TOOLS } from '../../../src/core/ai/editTools';
import { LIBRARY_TOOL } from '../../../src/core/ai/libraryTools';
import { READ_TOOLS } from '../../../src/core/ai/tools';
import { UI_TOOLS } from '../../../src/ui/ai/appControl';
import { MAX_DESCRIPTION, fitDescription, fitTool, planInstructions, planOutcome, planTurns } from '../../../src/core/ai/planRules';

const bytes = (t: string) => new TextEncoder().encode(t).length;

describe('asking on the user’s Claude plan', () => {
  it('cuts a long tool description to whole sentences, and gives it in full in the instructions', () => {
    const long = 'Changes the song. ' + 'Each operation does one thing to it. '.repeat(40);
    const cut = fitDescription(long);
    expect(bytes(cut)).toBeLessThanOrEqual(MAX_DESCRIPTION);
    expect(cut).toMatch(/^Changes the song\. Each operation does one thing to it\..*\(See “Tools in full” in the first message\.\)$/);
    expect(fitDescription('Short.')).toBe('Short.');
    const ins = planInstructions('You help.', [{ name: 'edit_song', description: long, input_schema: {} }, { name: 'read_app', description: 'Reads.', input_schema: {} }].map(fitTool));
    expect(ins).toContain('<instructions>\nYou help.\n</instructions>');
    expect(ins).toContain(`### edit_song\n${long}`);
    expect(ins).not.toContain('### read_app');
    expect(planInstructions('You help.', [])).not.toContain('Tools in full');
  });

  // The runtime refuses the whole question for one tool over its limits: 1 KiB of description, 4 KiB of schema
  it.each([...READ_TOOLS, ...UI_TOOLS, ...EDIT_TOOLS, LIBRARY_TOOL, MEASURE_TOOL, ANALYSIS_TOOL, BOUNCE_TOOL, MATCH_TOOL].map(t => [t.name, t] as const))('fits %s, and loses nothing of it', (_, t) => {
    const f = fitTool(t), whole = JSON.stringify([f, planInstructions('', [f])]);
    expect(bytes(f.description)).toBeLessThanOrEqual(1024);
    expect(bytes(JSON.stringify(f.inputSchema))).toBeLessThanOrEqual(4096);
    const props = (x: unknown) => (x as { properties?: Record<string, { description?: string; type?: string }> }).properties ?? {};
    expect(Object.keys(props(f.inputSchema))).toEqual(Object.keys(props(t.input_schema)));
    for (const text of [t.description!, ...Object.values(props(t.input_schema)).map(p => p.description ?? '')]) expect(whole).toContain(JSON.stringify(text).slice(1, -1));
  });

  it('cuts the longest text of a schema that is too large, and no more than it must', () => {
    const f = fitTool({ name: 'set_ui', description: 'Sets.', input_schema: { type: 'object', properties: { a: { type: 'string', description: 'Short.' }, b: { type: 'object', description: 'Many things: ' + 'x, '.repeat(1500) }, c: { type: 'string', description: 'Text. '.repeat(50) } } } });
    expect(f.cut.map(c => c.of)).toEqual(['set_ui, “b”']);
    expect(JSON.stringify(f.inputSchema)).toContain('“Tools in full”');
  });

  it('sends the instructions, the conversation as text and the question with the app’s state', () => {
    const shown: ShownEntry[] = [
      { role: 'user', parts: [{ kind: 'text', text: 'Add a bass' }] },
      { role: 'assistant', parts: [{ kind: 'text', text: 'Adding it.' }, { kind: 'tool', text: 'Read the song' }, { kind: 'text', text: 'Done.' }] },
      { role: 'assistant', parts: [{ kind: 'note', text: 'Stopped.' }] },
    ];
    expect(planTurns('RULES', shown, 'Louder', 'Song: “Tune”.')).toEqual([
      { role: 'user', content: 'RULES' },
      { role: 'user', content: 'Add a bass' },
      { role: 'assistant', content: 'Adding it.\n\nDone.' },
      { role: 'user', content: '<app_state>\nSong: “Tune”.\n</app_state>\n\nLouder' },
    ]);
  });

  it('leaves out the oldest of a conversation too large to send', () => {
    const shown: ShownEntry[] = ['one', 'two', 'three'].map(t => ({ role: 'user', parts: [{ kind: 'text', text: t.repeat(10) }] }));
    const turns = planTurns('R', shown, 'q', 's', 1 + bytes('<app_state>\ns\n</app_state>\n\nq') + 85);
    expect(turns.map(t => t.content.slice(0, 3))).toEqual(['R', 'two', 'thr', '<ap']);
  });

  it('says what a failure means, and when the plan cannot be used here', () => {
    expect(planOutcome({ code: 'cancelled' })).toEqual({ text: 'Stopped.', problem: false, lost: false });
    expect(planOutcome({ code: 'rate_limited', reason: 'usage_limit' }).text).toMatch(/usage limit/);
    expect(planOutcome({ code: 'rate_limited' }).text).toMatch(/Too many/);
    expect(planOutcome({ code: 'not_granted' }).lost).toBe(true);
    expect(planOutcome({ code: 'tools_unavailable' }).lost).toBe(true);
    expect(planOutcome({ code: 'upstream_error' }).lost).toBe(false);
    expect(planOutcome({ code: 'invalid_request' })).toMatchObject({ text: expect.stringMatching(/asking again is not likely/), problem: true, lost: false });
    expect(planOutcome({ code: 'something new' }).problem).toBe(true);
  });
});
