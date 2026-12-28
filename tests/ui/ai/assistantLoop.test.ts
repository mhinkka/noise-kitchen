import type { BetaContentBlock, BetaMessage, BetaMessageStreamParams } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AskFailure } from '../../../src/core/ai/apiProblems';
import type { Attached } from '../../../src/core/ai/attachments';
import { filesNamed } from '../../../src/core/ai/conversation';
import { CLAUDE_MODELS, modelFrom } from '../../../src/core/ai/models';
import { AssistantLoop, MAX_ROUNDS, requestFor, type AskSettings, type Streamer, type ToolRunner } from '../../../src/ui/ai/assistantLoop';
import { CHAT_KEY, ConversationStore } from '../../../src/ui/ai/conversationStore';

/** A localStorage in memory. */
function memoryStorage() {
  const kept = new Map<string, string>();
  globalThis.localStorage = {
    getItem: k => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: k => { kept.delete(k); },
    clear: () => kept.clear(), key: i => [...kept.keys()][i] ?? null, get length() { return kept.size; },
  } as Storage;
  return kept;
}

/** A message as the API would answer. */
const message = (content: unknown[], stop: BetaMessage['stop_reason'] = 'end_turn'): BetaMessage => ({
  id: 'msg', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: content as BetaContentBlock[], stop_reason: stop,
  usage: { input_tokens: 1000, output_tokens: 100 },
} as unknown as BetaMessage);
const text = (t: string) => ({ type: 'text', text: t, citations: null });
const use = (id: string, name: string, input: unknown) => ({ type: 'tool_use', id, name, input });

/** A streamer that answers from a script, one step per request, and records what it was asked. */
function scripted(steps: ((p: BetaMessageStreamParams, signal: AbortSignal, onText: (t: string) => void) => BetaMessage | Promise<BetaMessage>)[]) {
  const asked: BetaMessageStreamParams[] = [];
  const stream: Streamer = async (p, signal, onText) => {
    asked.push(structuredClone(p));
    const step = steps.shift();
    if (!step) throw new Error('The script ran out');
    return step(p, signal, onText);
  };
  return { stream, asked };
}

const SETTINGS: AskSettings = { model: CLAUDE_MODELS[0], effort: 'medium', system: 'You help.', tools: [] };
let kept: Map<string, string>;
beforeEach(() => { kept = memoryStorage(); });
afterEach(() => { delete (globalThis as { localStorage?: Storage }).localStorage; });

function loopWith(stream: Streamer, runTool: ToolRunner = name => ({ text: `${name} result`, error: false })) {
  const store = new ConversationStore();
  const loop = new AssistantLoop({ stream, store, runTool, settings: () => SETTINGS, describeUi: () => 'Song: “Tune”.' });
  return { loop, store };
}

describe('the assistant’s loop', () => {
  it('sends the state of the UI with the question, streams the answer and keeps it', async () => {
    const { stream, asked } = scripted([(_, __, onText) => { onText('Hel'); onText('lo'); return message([text('Hello')]); }]);
    const { loop, store } = loopWith(stream), seen: string[] = [];
    loop.subscribe(() => { const t = loop.live?.parts.at(-1); if (t?.kind === 'text') seen.push(t.text); });
    await loop.ask('  What is this?  ');
    expect(asked[0].messages[0]).toEqual({ role: 'user', content: [{ type: 'text', text: '<app_state>\nSong: “Tune”.\n</app_state>' }, { type: 'text', text: 'What is this?' }] });
    expect(seen).toEqual(['Hel', 'Hello']);
    const c = store.get();
    expect(c.shown.map(e => e.parts.map(p => p.text).join())).toEqual(['What is this?', 'Hello']);
    expect(c.api).toHaveLength(2);
    expect(c.cost).toBeCloseTo((1000 * 4 + 100 * 20) / 1e6);
    expect(JSON.parse(kept.get(CHAT_KEY)!).api).toHaveLength(2);
    expect(loop.running).toBe(false);
    expect(loop.live).toBeNull();
  });

  it('keeps the question as it is asked, before any answer', async () => {
    let then = '';
    const { stream } = scripted([() => { then = kept.get(CHAT_KEY)!; return message([text('Done')]); }]);
    await loopWith(stream).loop.ask('Balance the mix');
    expect(JSON.parse(then).shown.at(-1).parts[0].text).toBe('Balance the mix');
  });

  it('answers a call whose tool failed unforeseen, so that the conversation goes on', async () => {
    const { stream, asked } = scripted([
      () => message([use('t1', 'edit_song', {}), use('t2', 'read_song', {})], 'tool_use'),
      () => message([text('That did not work.')]),
    ]);
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { loop, store } = loopWith(stream, name => { if (name === 'edit_song') throw new TypeError('boom'); return { text: 'song', error: false }; });
    await loop.ask('Change it');
    expect(asked[1].messages.at(-1)!.content).toMatchObject([{ type: 'tool_result', tool_use_id: 't1', is_error: true }, { type: 'tool_result', tool_use_id: 't2', content: 'song' }]);
    expect(store.get().shown.at(-1)!.parts.at(-1)).toEqual({ kind: 'text', text: 'That did not work.' });
    expect(said).toHaveBeenCalledOnce();
    said.mockRestore();
  });

  it('runs the tools asked for and sends back their results, then goes on', async () => {
    const { stream, asked } = scripted([
      () => message([text('Let me look.'), use('t1', 'read_song', {}), use('t2', 'read_docs', { module: 'VCF' })], 'tool_use'),
      () => message([text('It is a filter.')]),
    ]);
    const ran: string[] = [];
    const { loop, store } = loopWith(stream, name => { ran.push(name); return { text: name === 'read_docs' ? 'No such module' : 'song', error: name === 'read_docs' }; });
    await loop.ask('What does VCF do?');
    expect(ran).toEqual(['read_song', 'read_docs']);
    expect(asked[1].messages.at(-1)).toEqual({ role: 'user', content: [
      { type: 'tool_result', tool_use_id: 't1', content: 'song' },
      { type: 'tool_result', tool_use_id: 't2', content: 'No such module', is_error: true },
    ] });
    expect(store.get().shown[1].parts.map(p => `${p.kind}: ${p.text}`)).toEqual([
      // The call that failed shows no chip: Claude corrects it
      'text: Let me look.', 'tool: Read the song', 'text: It is a filter.',
    ]);
  });

  it('takes the next steps out of what it shows, keeps them with an answer that ended well, and sends the answer back as it came', async () => {
    const whole = 'Done.\n<next>\nAdd a bass line\n</next>';
    const { stream } = scripted([
      () => message([text('First.\n<next>\nToo early\n</next>'), use('t1', 'read_song', {})], 'tool_use'),
      (_, __, onText) => { onText('Done.\n<ne'); return message([text(whole)]); },
      () => message([text('No.')], 'refusal'),
      () => message([text('Plain.')]),
    ]);
    const { loop, store } = loopWith(stream), seen: string[] = [];
    loop.subscribe(() => { for (const p of loop.live?.parts ?? []) if (p.kind === 'text') seen.push(p.text); });
    await loop.ask('Do it');
    expect(store.get().shown[1]).toMatchObject({ next: ['Add a bass line'] });
    expect(seen.join()).not.toContain('<');
    expect(store.get().api.at(-1)).toMatchObject({ content: [{ text: whole }] });
    await loop.ask('Again');
    expect(store.get().shown[3]).not.toHaveProperty('next');
    await loop.ask('And again');
    expect(store.get().shown[5].next).toEqual([]);
  });

  it('shows the remarks made between tools, and what it is doing while one runs', async () => {
    const thought = (t: string) => ({ type: 'thinking', thinking: t, signature: 's' });
    const { stream } = scripted([
      () => message([thought(''), thought('The bass is too loud, so I turn it down.'), use('t1', 'edit_song', {})], 'tool_use'),
      () => message([text('Done.')]),
    ]);
    const { loop, store } = loopWith(stream), doing = new Set<string | undefined>();
    loop.subscribe(() => doing.add(loop.live?.doing));
    await loop.ask('Balance it');
    expect(store.get().shown[1].parts.map(p => p.text)).toEqual(['The bass is too loud, so I turn it down.', 'Used edit_song', 'Done.']);
    expect([...doing]).toEqual([undefined, 'Changing the song…']);
  });

  it('waits for a tool that answers once the app is drawn, and shows the chip it gives', async () => {
    const { stream, asked } = scripted([() => message([use('t1', 'set_ui', { view: 'tracks' })], 'tool_use'), () => message([text('There.')])]);
    const { loop, store } = loopWith(stream, () => new Promise(r => setTimeout(() => r({ text: 'shown', error: false, chip: 'Showed the tracks' }), 5)));
    await loop.ask('Where are the tracks?');
    expect(asked[1].messages.at(-1)).toEqual({ role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'shown' }] });
    expect(store.get().shown[1].parts.map(p => p.text)).toEqual(['Showed the tracks', 'There.']);
  });

  it('lists the changes a tool made, and ends every answer once, also one that failed', async () => {
    const { stream } = scripted([
      () => message([use('t1', 'edit_song', {})], 'tool_use'), () => message([text('Done.')]),
      () => { throw new AskFailure({ offline: true }); },
    ]);
    let ends = 0;
    const store = new ConversationStore();
    const loop = new AssistantLoop({
      stream, store, settings: () => SETTINGS, describeUi: () => '', ended: () => { ends++; },
      runTool: () => ({ text: 'done', error: false, chip: '', changes: [{ text: 'Set the tempo to 90 BPM' }, { text: 'Added the track “Bass”', track: 't2' }] }),
    });
    await loop.ask('Faster, and a bass');
    expect(store.get().shown[1].parts).toEqual([
      { kind: 'change', text: 'Set the tempo to 90 BPM' }, { kind: 'change', text: 'Added the track “Bass”', track: 't2' }, { kind: 'text', text: 'Done.' },
    ]);
    await loop.ask('Again');
    expect(ends).toBe(2);
  });

  it('runs the questions of an errand one after another as one answer, showing short texts for long ones', async () => {
    const { stream, asked } = scripted([() => message([text('Sounds done.')]), () => message([text('Mix done.')])]);
    let ends = 0;
    const store = new ConversationStore(), order: string[] = [];
    const loop = new AssistantLoop({ stream, store, settings: () => SETTINGS, describeUi: () => '', ended: () => { ends++; }, runTool: () => ({ text: '', error: false }) });
    await loop.run([
      { shown: 'First', sent: () => { order.push(`first after ${asked.length}`); return 'Long one'; } },
      { shown: 'Second', sent: () => { order.push(`second after ${asked.length}`); return 'Long two'; }, closing: 'Undo brings it back.' },
    ]);
    // Each is made when its turn comes, from the song as it is by then
    expect(order).toEqual(['first after 0', 'second after 1']);
    expect(asked[1].messages.map(m => (m.content as { text?: string }[]).at(-1)?.text)).toEqual(['Long one', 'Sounds done.', 'Long two']);
    expect(store.get().shown.map(e => e.parts.map(p => p.text))).toEqual([['First'], ['Sounds done.'], ['Second'], ['Mix done.', 'Undo brings it back.']]);
    expect(ends).toBe(1);
    expect(loop.running).toBe(false);
  });

  it('ends an errand at a question that fails, and at Stop', async () => {
    const steps = [{ shown: '1', sent: () => 'a' }, { shown: '2', sent: () => 'b', closing: 'All done' }];
    const failing = scripted([() => { throw new AskFailure({ offline: true }); }]), one = loopWith(failing.stream);
    await one.loop.run(steps);
    expect(failing.asked).toHaveLength(1);
    const { loop, store } = loopWith(async () => { loop.stop(); throw new AskFailure({ offline: true }, 'stopped'); });
    await loop.run(steps);
    expect(store.get().shown.filter(e => e.role === 'user').map(e => e.parts[0].text)).not.toContain('2');
    expect(loop.running).toBe(false);
  });

  it('asks the user’s yes on a card, waits for it, and takes Stop as a no', async () => {
    const { stream } = scripted([
      () => message([use('t1', 'transport', {})], 'tool_use'), () => message([text('Recording.')]),
      () => message([use('t2', 'transport', {})], 'tool_use'), () => message([text('Fine.')]),
    ]);
    const store = new ConversationStore(), answers: boolean[] = [];
    const loop = new AssistantLoop({
      stream, store, settings: () => SETTINGS, describeUi: () => '',
      runTool: async (_n, _i, approve) => { const yes = await approve('Record from your microphone?'); answers.push(yes); return { text: yes ? 'ok' : 'declined', error: !yes }; },
    });
    const first = loop.ask('Record me');
    await vi.waitFor(() => expect(loop.asking).toBe(true));
    expect(loop.live!.parts).toContainEqual({ kind: 'approval', text: 'Record from your microphone?' });
    loop.decide(true);
    await first;
    expect(store.get().shown[1].parts[0]).toEqual({ kind: 'approval', text: 'Record from your microphone?', answer: 'yes' });
    const second = loop.ask('Again');
    await vi.waitFor(() => expect(loop.asking).toBe(true));
    loop.stop();
    await second;
    expect(answers).toEqual([true, false]);
    expect(loop.asking).toBe(false);
  });

  it('offers web search when allowed, and leaves it out for good once a request with it is refused and one without is not', async () => {
    const searched = { type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'acid bass' } } as unknown as BetaContentBlock;
    const { stream, asked } = scripted([
      () => message([searched, text('Found it.')]),
      () => { throw new AskFailure({ status: 400, type: 'invalid_request_error' }); },
      () => message([text('Without.')]),
    ]);
    let refused = 0;
    const store = new ConversationStore();
    const loop = new AssistantLoop({
      stream, store, describeUi: () => '', runTool: () => ({ text: '', error: false }),
      settings: () => ({ ...SETTINGS, webSearch: refused === 0 }), webSearchRefused: () => { refused++; },
    });
    await loop.ask('What is acid bass?');
    expect(store.get().shown[1].parts[0]).toEqual({ kind: 'tool', text: 'Searched the web for “acid bass”' });
    await loop.ask('Again');
    expect(asked.map(p => (p.tools ?? []).some(t => 'name' in t && t.name === 'web_search'))).toEqual([true, true, false]);
    expect(refused).toBe(1);
    expect(store.get().shown[3].parts.map(x => x.text)).toEqual([expect.stringMatching(/does not allow web search/), 'Without.']);
  });

  it('blames no web search when the request without it fails too', async () => {
    const no = () => { throw new AskFailure({ status: 400, type: 'invalid_request_error' }); };
    const { stream } = scripted([no, no]);
    let refused = 0;
    const store = new ConversationStore();
    const loop = new AssistantLoop({ stream, store, describeUi: () => '', runTool: () => ({ text: '', error: false }), settings: () => ({ ...SETTINGS, webSearch: true }), webSearchRefused: () => { refused++; } });
    await loop.ask('Hi');
    expect(refused).toBe(0);
    expect(store.get().shown[1].parts[0]).toMatchObject({ kind: 'note', problem: true });
  });

  it('keeps the size of the conversation after each request', async () => {
    const { stream } = scripted([() => ({ ...message([text('Hi.')]), usage: { input_tokens: 10, cache_read_input_tokens: 4000, output_tokens: 90 } as BetaMessage['usage'] })]);
    const { loop, store } = loopWith(stream);
    await loop.ask('Hello');
    expect(store.get().context).toBe(4100);
  });

  it('keeps no refused answer, and says so', async () => {
    const { stream } = scripted([() => message([use('t1', 'read_song', {})], 'refusal')]);
    const { loop, store } = loopWith(stream);
    await loop.ask('Something');
    expect(store.get().api).toHaveLength(1);
    expect(store.get().shown[1].parts).toEqual([{ kind: 'note', text: expect.stringMatching(/declined/), problem: true }]);
  });

  it('does not run a tool whose input was cut off', async () => {
    const ran: string[] = [];
    const { stream } = scripted([() => message([use('t1', 'read_song', { track: 'Ba' })], 'max_tokens')]);
    const { loop, store } = loopWith(stream, n => { ran.push(n); return { text: '', error: false }; });
    await loop.ask('Something');
    expect(ran).toEqual([]);
    expect(store.get().shown[1].parts[0]).toMatchObject({ kind: 'note', problem: true });
  });

  it('stops when asked, keeping the question', async () => {
    const { stream } = scripted([(_, signal) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new AskFailure({}, 'stopped'))))]);
    const { loop, store } = loopWith(stream);
    const asking = loop.ask('Long question');
    expect(loop.running).toBe(true);
    loop.stop();
    await asking;
    expect(store.get().shown[1].parts).toEqual([{ kind: 'note', text: 'Stopped.', problem: false }]);
    expect(store.get().api).toHaveLength(1);
  });

  it('says plainly when the account has no credit, and asks again for an answer it could not read', async () => {
    const { stream, asked } = scripted([
      () => { throw new AskFailure({}, 'garbled'); },
      () => { throw new AskFailure({ status: 402, type: 'billing_error' }); },
    ]);
    const { loop, store } = loopWith(stream);
    await loop.ask('Hi');
    expect(asked).toHaveLength(2);
    expect(store.get().shown[1].parts[0].text).toMatch(/no credit left/);
  });

  it('stops after its greatest number of rounds of tools', async () => {
    const { stream, asked } = scripted(Array.from({ length: MAX_ROUNDS + 5 }, (_, i) => () => message([use(`t${i}`, 'read_app', {})], 'tool_use')));
    const { loop, store } = loopWith(stream);
    await loop.ask('Look forever');
    expect(asked).toHaveLength(MAX_ROUNDS);
    expect(store.get().shown[1].parts.at(-1)?.text).toMatch(/Stopped after 25 rounds/);
  });

  it('asks nothing while another answer runs, or for an empty question', async () => {
    const { stream, asked } = scripted([() => new Promise(r => setTimeout(() => r(message([text('Done')])), 5))]);
    const { loop } = loopWith(stream);
    const first = loop.ask('One');
    await loop.ask('Two');
    await loop.ask('   ');
    await first;
    expect(asked).toHaveLength(1);
  });
});

describe('guidance while an answer runs', () => {
  it('waits while a search still runs on the server, as only tool results may follow then', async () => {
    const search = { type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'dub' } };
    const { stream, asked } = scripted([() => message([search, use('t1', 'read_song', {})], 'tool_use'), () => message([use('t2', 'read_song', {})], 'tool_use'), () => message([text('Done.')])]);
    const { loop } = loopWith(stream, name => { if (asked.length === 1) void loop.send('Make it softer'); return { text: name, error: false }; });
    await loop.send('Change it');
    expect(asked[1].messages.at(-1)!.content).toHaveLength(1);
    expect(asked[2].messages.at(-1)!.content).toContainEqual({ type: 'text', text: 'Make it softer' });
  });
  it('goes after the tool results of the next request, and shows in the answer where it was read', async () => {
    const { stream, asked } = scripted([() => message([use('t1', 'read_song', {})], 'tool_use'), () => message([text('Softer it is.')])]);
    const { loop, store } = loopWith(stream, name => { void loop.send('Make it softer'); return { text: `${name} result`, error: false }; });
    await loop.send('Change it');
    expect(asked).toHaveLength(2);
    expect(asked[1].messages.at(-1)!.content).toEqual([{ type: 'tool_result', tool_use_id: 't1', content: 'read_song result' }, { type: 'text', text: 'Make it softer' }]);
    expect(store.get().shown[1].parts.map(p => p.kind)).toEqual(['tool', 'guidance', 'text']);
    expect(loop.guidance.waiting).toEqual([]);
  });

  it('is asked next when the answer ends first, within the same undo step', async () => {
    const { stream, asked } = scripted([() => { void loop.send('And a bass'); return message([text('Done.')]); }, () => message([text('Bass added.')])]);
    const ended = vi.fn(), store = new ConversationStore();
    const loop: AssistantLoop = new AssistantLoop({ stream, store, runTool: () => ({ text: '', error: false }), settings: () => SETTINGS, describeUi: () => '', ended });
    await loop.send('Change it');
    expect(asked).toHaveLength(2);
    expect(store.get().shown.map(e => e.parts.map(p => p.text).join())).toEqual(['Change it', 'Done.', 'And a bass', 'Bass added.']);
    expect(ended).toHaveBeenCalledTimes(1);
  });

  it('goes along with the next question of an errand', async () => {
    const { stream, asked } = scripted([() => { void loop.send('Keep the piano'); return message([text('One.')]); }, () => message([text('Two.')])]);
    const { loop, store } = loopWith(stream);
    await loop.run([{ shown: 'First', sent: () => 'Pass 1' }, { shown: 'Second', sent: () => 'Pass 2' }]);
    expect(asked).toHaveLength(2);
    expect(JSON.stringify(asked[1].messages.at(-1))).toMatch(/Pass 2.*Keep the piano/);
    expect(store.get().shown[2].parts.map(p => p.text)).toEqual(['Second', 'Keep the piano']);
  });

  it('comes back unread when the answer is stopped or fails', async () => {
    const back: string[] = [], store = new ConversationStore();
    const make = (stream: Streamer): AssistantLoop => new AssistantLoop({
      stream, store, settings: () => SETTINGS, describeUi: () => '', unread: t => back.push(t),
      runTool: () => { void loop.send('Softer'); loop.stop(); return { text: '', error: false }; },
    });
    let loop = make(scripted([() => message([use('t1', 'read_song', {})], 'tool_use'), () => { throw new AskFailure({}, 'stopped'); }]).stream);
    await loop.send('Change it');
    loop = make(async () => { void loop.send('Louder'); throw new AskFailure({ status: 401 }); });
    await loop.send('Again');
    expect(back).toEqual(['Softer', 'Louder']);
    expect(store.get().shown.flatMap(e => e.parts).some(p => p.kind === 'guidance')).toBe(false);
  });
});

describe('files attached', () => {
  const lyrics = { kind: 'text' as const, name: 'lyrics.txt', tag: 'ab12', text: 'La la' };
  const tagged = '<attachment_ab12 name="lyrics.txt" kind="Text">\nLa la\n</attachment_ab12>';

  it('go before the question, are handed over to be kept, and show with it', async () => {
    const { stream, asked } = scripted([() => message([text('Nice words.')])]), attached = vi.fn(), store = new ConversationStore();
    const loop = new AssistantLoop({ stream, store, runTool: () => ({ text: '', error: false }), settings: () => SETTINGS, describeUi: () => 'S', attached });
    await loop.send('Sing this', [lyrics]);
    expect((asked[0].messages[0].content as { text: string }[]).map(b => b.text)).toEqual(['<app_state>\nS\n</app_state>', tagged, 'Sing this']);
    expect(attached.mock.calls).toEqual([[[lyrics]]]);
    expect(store.get().shown[0].parts).toEqual([{ kind: 'text', text: 'Sing this' }, { kind: 'file', text: 'lyrics.txt', file: 'text' }]);
  });

  it('go along with guidance, and come back with it after Stop', async () => {
    const { stream, asked } = scripted([() => message([use('t1', 'read_song', {})], 'tool_use'), () => { void loop.send('And this', [lyrics]); loop.stop(); throw new AskFailure({}, 'stopped'); }]);
    const back = vi.fn(), store = new ConversationStore();
    const loop: AssistantLoop = new AssistantLoop({ stream, store, settings: () => SETTINGS, describeUi: () => '', unread: back,
      runTool: () => { void loop.send('Use these words', [lyrics]); return { text: 'ok', error: false }; } });
    await loop.send('Change it');
    expect((asked[1].messages.at(-1)!.content as { text?: string }[]).slice(1).map(b => b.text)).toEqual([tagged, 'Use these words']);
    expect(store.get().shown[1].parts.slice(0, 3).map(p => p.kind)).toEqual(['tool', 'guidance', 'file']);
    expect(back.mock.calls).toEqual([['And this', [lyrics]]]);
  });
});

describe('pictures and PDF files', () => {
  const picture: Attached = { kind: 'picture', name: 'notes.png', tag: 'ab12', type: 'image/webp', data: 'PICTURE' };
  const pdf: Attached = { kind: 'pdf', name: 'score.pdf', tag: 'cd34', data: 'PDF' };
  const settled = (kept: Attached[], ...answers: Parameters<typeof scripted>[0]) => {
    const { stream, asked } = scripted(answers), store = new ConversationStore();
    const loop = new AssistantLoop({ stream, store, runTool: () => ({ text: '', error: false }), settings: () => SETTINGS, describeUi: () => 'S',
      attached: fs => { kept.push(...fs); }, files: { get: n => kept.find(f => f.name === n), ready: async () => undefined } });
    return { loop, asked, store };
  };
  const blocks = (m: { content?: unknown }) => m.content as { type: string; source?: { data: string } }[];

  it('go with every later request too, the same each time, while the conversation kept has only their names', async () => {
    const { loop, asked, store } = settled([], () => message([text('One.')]), () => message([text('Two.')]));
    await loop.send('Play this', [picture, pdf]);
    await loop.send('And now?');
    expect(blocks(asked[0].messages[0]).map(b => b.source?.data ?? b.type)).toEqual(['text', 'text', 'PICTURE', 'PDF', 'text']);
    expect(asked[1].messages[0]).toEqual(asked[0].messages[0]);
    expect(JSON.stringify(store.get().api)).not.toMatch(/PICTURE|"PDF"/);
    expect([...filesNamed({ ...store.get(), shown: [] })]).toEqual(['notes.png', 'score.pdf']);
  });

  it('are left out after the API refused them, so that the conversation goes on', async () => {
    const { loop, asked, store } = settled([], () => { throw new AskFailure({ status: 400 }); }, () => message([text('Fine.')]));
    await loop.send('Read this', [pdf]);
    expect(store.get().shown[1].parts).toMatchObject([{ kind: 'note', problem: true, text: expect.stringMatching(/PDF file/) }]);
    await loop.send('Go on');
    expect(blocks(asked[1].messages[0]).map(b => b.type)).toEqual(['text', 'text', 'text', 'text']);
  });

  it('that are gone make the messages start afresh, and say so', async () => {
    const kept: Attached[] = [], { loop, asked, store } = settled(kept, () => message([text('One.')]), () => message([text('Two.')]));
    await loop.send('Play this', [picture]);
    kept.length = 0;
    await loop.send('And now?');
    expect(asked[1].messages).toHaveLength(1);
    expect(store.get().shown[3].parts[0]).toMatchObject({ kind: 'note', text: expect.stringMatching(/afresh/) });
  });
});

describe('a request to Claude', () => {
  it('caches the system prompt and the conversation, and sends the effort, compaction and the fallback', () => {
    const r = requestFor([{ role: 'user', content: 'Hi' }], SETTINGS);
    expect(r).toMatchObject({
      model: 'claude-opus-5-6', thinking: { type: 'adaptive', display: 'updates', block_binding: { prefix_mismatch_behavior: 'drop_block' } }, output_config: { effort: 'medium' }, cache_control: { type: 'ephemeral' },
      system: [{ type: 'text', text: 'You help.', cache_control: { type: 'ephemeral' } }],
      context_management: { edits: [{ type: 'compact_20260112' }] }, fallbacks: 'default',
      betas: ['compact-2026-01-12', 'server-side-fallback-2026-07-01', 'thinking-display-updates-2026-08-18', 'thinking-binding-controls-2026-08-01'],
    });
    expect(r).not.toHaveProperty('tool_choice');
  });
  it('sends no fallback with Claude Haiku 5.5, which has none', () => {
    const r = requestFor([], { ...SETTINGS, model: CLAUDE_MODELS.find(m => m.id === 'claude-haiku-5-5')! });
    expect(r).not.toHaveProperty('fallbacks');
    expect(r.thinking).toEqual({ type: 'adaptive', block_binding: { prefix_mismatch_behavior: 'drop_block' } });
    expect(r.betas).toEqual(['compact-2026-01-12', 'thinking-binding-controls-2026-08-01']);
  });
  it('asks an older model only for what it takes', () => {
    const r = requestFor([{ role: 'user', content: 'Hi' }], { ...SETTINGS, webSearch: true, model: modelFrom({ id: 'claude-haiku-4-5-20251001', max_tokens: 8000 }) });
    for (const k of ['thinking', 'output_config', 'context_management', 'fallbacks']) expect(r).not.toHaveProperty(k);
    expect(r).toMatchObject({ betas: [], max_tokens: 8000, tools: [{ type: 'web_search_20250305' }] });
    const opus = requestFor([], { ...SETTINGS, model: modelFrom({ id: 'claude-opus-4-8' }) });
    expect(opus).toMatchObject({ thinking: { type: 'adaptive' }, betas: ['compact-2026-01-12'] });
    expect(opus.thinking).not.toHaveProperty('block_binding');
  });
});

describe('asking a question again in other words', () => {
  const words = (s: ConversationStore) => s.get().shown.map(e => e.parts.map(p => p.text).join());
  const questions = (s: ConversationStore) => s.get().shown.filter(e => e.role === 'user');

  it('takes the place of the question and all after it, and keeps what came before and the cost', async () => {
    const { stream, asked } = scripted(['A1', 'A2', 'A3', 'B2'].map(t => () => message([text(t)])));
    const { loop, store } = loopWith(stream);
    for (const q of ['One', 'Two', 'Three']) await loop.ask(q);
    const cost = store.get().cost;
    await loop.resend(questions(store)[1], '  Two, but louder ');
    expect(words(store)).toEqual(['One', 'A1', 'Two, but louder', 'B2']);
    expect(asked[3].messages).toHaveLength(3);
    expect(asked[3].messages.slice(0, 2)).toEqual(asked[1].messages.slice(0, 2));
    expect(store.get().cost).toBeGreaterThan(cost);
    expect(JSON.parse(kept.get(CHAT_KEY)!).shown).toHaveLength(4);
  });

  it('counts questions, not the results of tools', async () => {
    const { stream, asked } = scripted([() => message([use('t1', 'read_song', {})], 'tool_use'), () => message([text('A1')]), () => message([text('A2')]), () => message([text('B2')])]);
    const { loop, store } = loopWith(stream);
    await loop.ask('One');
    await loop.ask('Two');
    await loop.resend(questions(store)[1], 'Zwei');
    expect(asked[3].messages).toHaveLength(5);
    expect(words(store).slice(-2)).toEqual(['Zwei', 'B2']);
  });

  it('stops the answer that runs first', async () => {
    const { stream } = scripted([
      (_, signal) => new Promise((_res, rej) => signal.addEventListener('abort', () => rej(new AskFailure({ offline: true }, 'stopped')))),
      () => message([text('B1')]),
    ]);
    const { loop, store } = loopWith(stream), first = loop.ask('One');
    await vi.waitFor(() => expect(loop.live).not.toBeNull());
    await loop.resend(questions(store)[0], 'Uno');
    await first;
    expect(words(store)).toEqual(['Uno', 'B1']);
    expect(loop.running).toBe(false);
  });

  it('leaves alone what the app asked, what is no longer kept, and empty words', async () => {
    const { stream } = scripted(['A1', 'A2'].map(t => () => message([text(t)])));
    const { loop, store } = loopWith(stream);
    await loop.run([{ shown: 'First pass (1 of 1).', sent: () => 'Do this and that' }]);
    await loop.ask('Two');
    const before = words(store), [pass, two] = questions(store);
    await loop.resend(pass, 'Other');
    await loop.resend(two, '  ');
    store.set({ ...store.get(), api: [] });
    await loop.resend(two, 'Other');
    expect(words(store)).toEqual(before);
  });
});
