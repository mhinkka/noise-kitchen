import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLAUDE_MODELS } from '../../../src/core/ai/models';
import { AssistantLoop, type ToolRunner } from '../../../src/ui/ai/assistantLoop';
import { ClaudePlan, type SampleOptions, type SampleTurn, type Sampler } from '../../../src/ui/ai/claudePlan';
import { ConversationStore } from '../../../src/ui/ai/conversationStore';
import { PlanAsker } from '../../../src/ui/ai/planAsker';

beforeEach(() => {
  const kept = new Map<string, string>();
  globalThis.localStorage = {
    getItem: k => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: k => { kept.delete(k); },
    clear: () => kept.clear(), key: i => [...kept.keys()][i] ?? null, get length() { return kept.size; },
  } as Storage;
});
afterEach(() => { delete (globalThis as { localStorage?: Storage }).localStorage; });

const TOOLS = [
  { name: 'read_song', description: 'Reads the song.', input_schema: { type: 'object', properties: {} } },
  { name: 'edit_song', description: 'Changes the song. '.repeat(80), input_schema: { type: 'object', properties: {} } },
];

/** The loop asking on the plan with the sampler given; no streamer, as the API must never be called. */
function planLoop(sample: Sampler, runTool: ToolRunner = name => ({ text: `${name} result`, error: false }), lost = vi.fn()) {
  const store = new ConversationStore();
  const asker = new PlanAsker(sample, () => ({ model: CLAUDE_MODELS[1], effort: 'low', system: 'You help.', tools: TOOLS, maxTools: 20 }), lost);
  const loop = new AssistantLoop({
    stream: () => { throw new Error('The API was called'); }, store, runTool, plan: () => asker,
    settings: () => { throw new Error('The API was asked'); }, describeUi: () => 'Song: “Tune”.',
  });
  return { loop, store, lost };
}

describe('the assistant on the user’s Claude plan', () => {
  it('asks once with the conversation, the model and effort chosen, and keeps the answer as text', async () => {
    let got: { input: SampleTurn[]; o: SampleOptions } | undefined;
    const { loop, store } = planLoop(async (input, o) => {
      got = { input, o };
      o.onText?.({ text: 'Hel', delta: 'Hel' });
      o.onText?.({ text: 'Hello', delta: 'lo' });
      return { text: 'Hello', truncated: false };
    });
    await loop.ask('What is this?');
    expect(got!.input[0].content).toContain('You help.');
    expect(got!.input.at(-1)).toEqual({ role: 'user', content: '<app_state>\nSong: “Tune”.\n</app_state>\n\nWhat is this?' });
    expect([got!.o.model, got!.o.modelTier, got!.o.effort]).toEqual(['claude-sonnet-5-5', 'default', 'low']);
    expect(got!.o.tools!.map(t => t.name)).toEqual(['read_song', 'edit_song']);
    expect(new TextEncoder().encode(got!.o.tools![1].description).length).toBeLessThanOrEqual(1000);
    const c = store.get();
    expect(c.shown.at(-1)).toMatchObject({ role: 'assistant', parts: [{ kind: 'text', text: 'Hello' }], cost: 0, next: [] });
    expect(c.api.at(-1)).toEqual({ role: 'assistant', content: 'Hello' });
  });

  it('hands guidance over in one tool result, in a tag that only this question knows', async () => {
    let rules = '';
    const got: string[] = [];
    const { loop, store } = planLoop(async (input, o) => {
      rules = input[0].content;
      void loop.send('Make it softer');
      got.push(...await Promise.all([o.tools![0].execute({}, { signal: o.signal! }), o.tools![0].execute({}, { signal: o.signal! })]) as string[]);
      return { text: 'Softer it is.', truncated: false };
    });
    await loop.send('Change it');
    const tag = /<(user_says_[0-9a-f]{12})>/.exec(rules)![1];
    expect(got).toEqual([`read_song result\n\n<${tag}>\nMake it softer\n</${tag}>`, 'read_song result']);
    expect(store.get().shown[1].parts.map(p => p.kind)).toEqual(['tool', 'guidance', 'tool', 'text']);
    expect(store.get().api.slice(1)).toEqual([{ role: 'user', content: 'Make it softer' }, { role: 'assistant', content: 'Softer it is.' }]);
  });

  it('runs the tools one after another, between the texts of the rounds, and reports a failed one as an error', async () => {
    const order: string[] = [];
    const runTool: ToolRunner = async name => {
      order.push(`start ${name}`);
      await new Promise(r => setTimeout(r, 5));
      order.push(`end ${name}`);
      return name === 'edit_song' ? { text: 'No such track.', error: true } : { text: 'A song', error: false };
    };
    const { loop, store } = planLoop(async (_, o) => {
      o.onText?.({ text: 'Let me look.', delta: 'Let me look.' });
      const [read, edit] = o.tools!;
      const results = await Promise.allSettled([read.execute({}, { signal: new AbortController().signal }), edit.execute({}, { signal: new AbortController().signal })]);
      expect(results[0]).toEqual({ status: 'fulfilled', value: 'A song' });
      expect(results[1]).toMatchObject({ status: 'rejected', reason: new Error('No such track.') });
      o.onText?.({ text: 'Let me look.\n\nDone.', delta: '\n\nDone.' });
      return { text: 'Let me look.\n\nDone.', truncated: false };
    }, runTool);
    await loop.ask('Fix it');
    expect(order).toEqual(['start read_song', 'end read_song', 'start edit_song', 'end edit_song']);
    expect(store.get().shown.at(-1)!.parts).toEqual([
      { kind: 'text', text: 'Let me look.' }, { kind: 'tool', text: 'Read the song' }, { kind: 'text', text: '\n\nDone.' },
    ]);
  });

  it('keeps what was written before a failure, and gives up the plan when it is not allowed', async () => {
    const { loop, store, lost } = planLoop(async (_, o) => {
      o.onText?.({ text: 'Half', delta: 'Half' });
      throw { code: 'not_granted', message: 'declined', text: 'Half' };
    });
    await loop.ask('Hi');
    expect(store.get().shown.at(-1)!.parts).toEqual([
      { kind: 'text', text: 'Half' }, { kind: 'note', text: expect.stringMatching(/not allowed/), problem: true },
    ]);
    expect(lost).toHaveBeenCalledOnce();
  });

  it('takes back what was written when Claude declines, and says a stop is no problem', async () => {
    const refused = planLoop(async (_, o) => { o.onText?.({ text: 'Sure', delta: 'Sure' }); throw { code: 'refused', message: '' }; });
    await refused.loop.ask('Hi');
    expect(refused.store.get().shown.at(-1)!.parts).toEqual([{ kind: 'note', text: expect.stringMatching(/declined/), problem: true }]);
    const stopped = planLoop(async () => { throw { code: 'cancelled', message: '' }; });
    await stopped.loop.ask('Hi');
    expect(stopped.store.get().shown.at(-1)!.parts).toEqual([{ kind: 'note', text: 'Stopped.', problem: false }]);
    expect(stopped.lost).not.toHaveBeenCalled();
  });
});

describe('whether the plan can be used', () => {
  it('is usable only where the runtime offers sample with page tools', async () => {
    const sample = Object.assign(async () => ({ text: '', truncated: false }), { limits: async () => ({ tools: { maxCount: 16 } }) });
    const plan = new ClaudePlan();
    await plan.start({ use: async name => (name === 'sample' ? sample : null) });
    expect(plan.state).toMatchObject({ status: 'ready', maxTools: 16 });
    plan.lost();
    expect(plan.sampler).toBeNull();
    const noTools = new ClaudePlan();
    await noTools.start({ use: async () => Object.assign(sample, { limits: async () => ({}) }) });
    expect(noTools.state.status).toBe('none');
    const pages = new ClaudePlan();
    await pages.start(undefined);
    expect(pages.state.status).toBe('none');
  });
});
