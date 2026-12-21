// The assistant's loop: asks Claude, streams its answer, runs the tools it asks for and sends back their results, until it is done, the user
// presses Stop, or it has used MAX_ROUNDS rounds of tools. How Claude is asked, how the tools run and what the UI looks like are given to it
// (Strategy), so that tests answer from a script and never call the API. See decisions 1, 7 and 9 of docs/ai-plan.md.
import type { BetaContentBlock, BetaMessage, BetaMessageParam, BetaMessageStreamParams, BetaToolResultBlockParam } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { AskFailure, problemText } from '../../core/ai/apiProblems';
import { requestCost } from '../../core/ai/cost';
import type { Conversation, ShownEntry, ShownPart } from '../../core/ai/conversation';
import type { Change } from '../../core/ai/operations';
import type { ClaudeModel, Effort } from '../../core/ai/models';
import type { ConversationStore } from './conversationStore';

/** Asks Claude once, streaming: calls onText with each piece of text as it comes, resolves to the whole message, and rejects with an AskFailure. */
export type Streamer = (params: BetaMessageStreamParams, signal: AbortSignal, onText: (text: string) => void) => Promise<BetaMessage>;

/**
 * What a tool did: its result for Claude, whether that is an error Claude should correct, the words of its chip in the panel (none if
 * empty), and the changes it made to the song, for the answer's Changes list.
 */
export interface ToolOutcome { text: string; error: boolean; chip?: string; changes?: Change[] }

/** Runs a tool, at once or once the app has drawn what it changed. */
export type ToolRunner = (name: string, input: unknown) => ToolOutcome | Promise<ToolOutcome>;

/** What one request is made with, read afresh for each, as the user may change the model or effort between answers. */
export interface AskSettings { model: ClaudeModel; effort: Effort; system: string; tools: BetaMessageStreamParams['tools'] }

/** What the loop is given. */
export interface LoopParts {
  stream: Streamer; runTool: ToolRunner; settings(): AskSettings; store: ConversationStore;
  /** The state of the UI, sent at the start of each question (decision 11). */
  describeUi(): string;
  /** Called when an answer ends, however it ends, before it is kept: where the answer's changes become one undo step (decision 51). */
  ended?(): void;
}

/** How many rounds of tools one answer may use, so that it cannot run away. */
export const MAX_ROUNDS = 25;
/** How many times in a row an answer that could not be read is asked for again. */
const MAX_RETRIES = 2;
/** The longest answer of one request, in tokens. */
const MAX_TOKENS = 32_000;
/** The size of the conversation at which the API summarises its older part, in input tokens (its least is 50,000). */
export const COMPACT_AT = 100_000;

/** What the panel shows while an answer comes: the answer so far, or null when none is running. */
export type LiveAnswer = ShownEntry | null;

/** The request for the conversation so far: cached system prompt and tools, adaptive thinking, the effort chosen, compaction and fallbacks. */
export function requestFor(api: BetaMessageParam[], s: AskSettings): BetaMessageStreamParams {
  // Claude Haiku 5.5 has no server-side fallback for refusals
  const fallback = s.model.id !== 'claude-haiku-5-5';
  return {
    model: s.model.id, max_tokens: MAX_TOKENS,
    system: [{ type: 'text', text: s.system, cache_control: { type: 'ephemeral' } }],
    tools: s.tools, messages: api,
    thinking: { type: 'adaptive' }, output_config: { effort: s.effort },
    // The newest message is cached too, so the next request reads the whole conversation so far from the cache
    cache_control: { type: 'ephemeral' },
    context_management: { edits: [{ type: 'compact_20260112', trigger: { type: 'input_tokens', value: COMPACT_AT } }] },
    betas: fallback ? ['compact-2026-01-12', 'server-side-fallback-2026-07-01'] : ['compact-2026-01-12'],
    ...(fallback ? { fallbacks: 'default' as const } : {}),
  };
}

/** The tool chips' words: what Claude looked at. */
function toolText(name: string, input: unknown): string {
  const i = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const of = (k: string) => (typeof i[k] === 'string' ? ` “${i[k]}”` : '');
  switch (name) {
    case 'read_app': return 'Looked at the rack';
    case 'read_song': return i.clip ? 'Read the notes of a clip' : i.track ? `Read the track${of('track')}` : 'Read the song';
    case 'read_instrument': return `Read the instrument${i.track ? ` of${of('track')}` : ''}`;
    case 'read_docs': return i.module ? `Read the documentation of${of('module')}` : i.topic ? `Read${of('topic')} in the guide` : 'Looked through the documentation';
    case 'list_saved': return 'Looked at what is saved';
    default: return `Used ${name}`;
  }
}

/** The conversation loop (state and behaviour). The panel reads `live` and `running`, and calls ask and stop. */
export class AssistantLoop {
  #live: LiveAnswer = null;
  #abort: AbortController | null = null;
  readonly #listeners = new Set<() => void>();

  constructor(private readonly parts: LoopParts) {}

  /** The answer coming now, or null. */
  get live(): LiveAnswer { return this.#live; }
  /** Whether an answer is running. */
  get running() { return this.#abort !== null; }

  /** Calls fn on every change; returns the call that stops it. */
  subscribe = (fn: () => void) => { this.#listeners.add(fn); return () => { this.#listeners.delete(fn); }; };

  /** Stops the answer running: what it said so far is kept. */
  stop() { this.#abort?.abort(); }

  /** Asks a question and runs the answer to its end. Does nothing while another answer runs. */
  async ask(question: string): Promise<void> {
    const text = question.trim();
    if (!text || this.running) return;
    const { store } = this.parts, abort = new AbortController();
    this.#abort = abort;
    const before = store.get();
    const api: BetaMessageParam[] = [...before.api, {
      role: 'user',
      content: [{ type: 'text', text: `<app_state>\n${this.parts.describeUi()}\n</app_state>` }, { type: 'text', text }],
    }];
    const asked: ShownEntry = { role: 'user', parts: [{ kind: 'text', text }] };
    store.set({ ...before, api, shown: [...before.shown, asked] });
    const answer: ShownPart[] = [];
    let cost = 0, streamed = '';
    const show = () => this.#show({ role: 'assistant', parts: streamed ? [...answer, { kind: 'text', text: streamed }] : [...answer], cost });
    const note = (t: string, problem = false) => answer.push({ kind: 'note', text: t, problem });
    show();

    try {
      for (let round = 0, retries = 0; ; ) {
        const settings = this.parts.settings();
        let msg: BetaMessage;
        try {
          msg = await this.parts.stream(requestFor(api, settings), abort.signal, t => { streamed += t; show(); });
          retries = 0;
        } catch (e) {
          streamed = '';
          const f = e instanceof AskFailure ? e : new AskFailure({ offline: true });
          if (f.how === 'garbled' && retries++ < MAX_RETRIES) continue;
          note(f.how === 'stopped' ? 'Stopped.' : f.how === 'garbled' ? 'The answer could not be read. Ask again.' : problemText(f.failure), f.how !== 'stopped');
          break;
        }
        streamed = '';
        cost += requestCost(msg.usage, settings.model);
        this.#took(msg.content, answer);
        const uses = msg.content.filter((b): b is Extract<BetaContentBlock, { type: 'tool_use' }> => b.type === 'tool_use');
        // A refused answer is not kept: it may end in a tool call cut off mid-way, which could never be answered
        if (msg.stop_reason === 'refusal') { note('The assistant declined to answer this. Try asking in another way.', true); break; }
        if (msg.stop_reason === 'max_tokens' && uses.length) { note('The answer grew too long and was cut off. Ask for less at a time.', true); break; }
        api.push({ role: 'assistant', content: msg.content });
        if (msg.stop_reason === 'model_context_window_exceeded') { note('The conversation is too long to go on. Clear it to start afresh.', true); break; }
        if (msg.stop_reason === 'pause_turn') continue;
        if (msg.stop_reason !== 'tool_use' || !uses.length) {
          if (msg.stop_reason === 'max_tokens') note('The answer was cut off at its greatest length.');
          break;
        }
        // One after another, as each may change what the next reads; every call gets its result, even after Stop, so that the conversation stays whole
        const results: BetaToolResultBlockParam[] = [];
        for (const u of uses) {
          const r = await this.parts.runTool(u.name, u.input);
          // A failed call says nothing in the panel: Claude corrects it and tries again
          const chip = r.chip ?? (r.error ? null : toolText(u.name, u.input));
          if (chip) answer.push({ kind: 'tool', text: chip });
          for (const c of r.changes ?? []) answer.push({ kind: 'change', ...c });
          results.push({ type: 'tool_result', tool_use_id: u.id, content: r.text, ...(r.error ? { is_error: true } : {}) });
          show();
        }
        api.push({ role: 'user', content: results });
        show();
        if (++round >= MAX_ROUNDS) { note(`Stopped after ${MAX_ROUNDS} rounds of tools. Ask again to go on.`); break; }
      }
    } finally {
      this.parts.ended?.();
      const now = store.get();
      store.set({ api, shown: [...now.shown, { role: 'assistant', parts: answer, cost }], cost: now.cost + cost });
      if (store.save()) store.set(withNote(store.get(), 'The conversation grew too large to keep whole; the assistant starts afresh from here.'));
      this.#abort = null;
      this.#show(null);
    }
  }

  /** Adds what a message says to the parts shown: its text, and a note when the older conversation was summarised. */
  #took(content: readonly BetaContentBlock[], answer: ShownPart[]) {
    for (const b of content) {
      if (b.type === 'text' && b.text.trim()) answer.push({ kind: 'text', text: b.text });
      else if (b.type === 'compaction') answer.push({ kind: 'note', text: 'The assistant summarised the older part of the conversation to keep it short.' });
    }
  }

  #show(a: LiveAnswer) { this.#live = a; this.#listeners.forEach(fn => fn()); }
}

/** The conversation with a note from the app at its end. */
const withNote = (c: Conversation, text: string): Conversation => ({ ...c, shown: [...c.shown, { role: 'assistant', parts: [{ kind: 'note', text }] }] });
