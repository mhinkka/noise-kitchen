// The assistant's loop: asks Claude, streams its answer, runs the tools it asks for and sends back their results, until it is done, the user
// presses Stop, or it has used MAX_ROUNDS rounds of tools. How Claude is asked, how the tools run and what the UI looks like are given to it
// (Strategy), so that tests answer from a script and never call the API. Claude is asked with the user's API key here, or, where the app runs
// as an artifact on claude.ai, on the user's Claude plan by an Asker of its own (planAsker.ts, decision 55). See decisions 1, 7 and 9 of
// docs/ai-plan.md.
import type { BetaContentBlock, BetaMessage, BetaMessageParam, BetaMessageStreamParams, BetaToolResultBlockParam } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { AskFailure, problemText } from '../../core/ai/apiProblems';
import { attachmentsText, type Attached, type Said } from '../../core/ai/attachments';
import { fileBlocks, filesReferred, withBytes, withoutFiles } from '../../core/ai/fileBlocks';
import { requestCost } from '../../core/ai/cost';
import { fileParts, type Conversation, type ShownEntry, type ShownPart } from '../../core/ai/conversation';
import { COMPACT_AT, contextOf } from '../../core/ai/context';
import { ADDED, beforeQuestion, questionFiles, STATE_START } from '../../core/ai/editQuestion';
import type { Approve, ToolOutcome } from '../../core/ai/toolOutcome';
import { messagesFor, serverAtWork } from '../../core/ai/messagesFor';
import type { ClaudeModel, Effort } from '../../core/ai/models';
import { splitNext } from '../../core/ai/nextSteps';
import { doingText } from '../../core/ai/workGroups';
import type { ConversationStore } from './conversationStore';
import { GuidanceQueue } from './guidance';

/** Asks Claude once, streaming: calls onText with each piece of text as it comes, resolves to the whole message, and rejects with an AskFailure. */
export type Streamer = (params: BetaMessageStreamParams, signal: AbortSignal, onText: (text: string) => void) => Promise<BetaMessage>;

/** Runs a tool, at once or once the app has drawn what it changed. signal: aborted when the user stops the answer, for a tool that takes long. */
export type ToolRunner = (name: string, input: unknown, approve: Approve, signal: AbortSignal) => ToolOutcome | Promise<ToolOutcome>;

/** What one request is made with, read afresh for each, as the user may change the model or effort between answers. */
export interface AskSettings {
  model: ClaudeModel; effort: Effort; system: string; tools: BetaMessageStreamParams['tools'];
  /** Whether Claude may search the web, with the server's tool (decision 53). */
  webSearch?: boolean;
}

/** The server's web search, run by Anthropic: nothing of it passes through the page. A few searches per request at most, as each costs. */
export const WEB_SEARCH_TOOL = { type: 'web_search_20260318', name: 'web_search', max_uses: 5 } as const;
/** The same for models before 4.6, which do not take the newer one. */
const BASIC_SEARCH_TOOL = { type: 'web_search_20250305', name: 'web_search', max_uses: 5 } as const;

/**
 * One answer under way, as the way of asking Claude (an Asker) sees it: the loop keeps what is shown and kept, and runs the tools with
 * their approvals, chips and changes, whichever way Claude is asked.
 */
export interface Turn {
  /** The conversation for the API, its newest message this question with the app's state. What the Asker adds to it is kept. */
  readonly api: BetaMessageParam[];
  /** The conversation as shown, before this question. */
  readonly shown: readonly ShownEntry[];
  /** The question as sent, after what is attached to it, and the state of the app sent with it. */
  readonly question: string; readonly appState: string;
  /** The files attached to the question, for a way of asking that sends pictures beside its words. */
  readonly files: readonly Attached[];
  readonly signal: AbortSignal;
  /** The text being written now, shown after the parts so far; '' when there is none. */
  streaming(text: string): void;
  /** Adds a finished text to the answer, in place of the text streamed. */
  text(text: string): void;
  /** Adds a note from the app to the answer. */
  note(text: string, problem?: boolean): void;
  /** Adds a chip saying what Claude did by itself, such as a web search. */
  chip(text: string): void;
  /** Takes back the texts of this answer: Claude withdrew them. */
  withdraw(): void;
  /** Runs a tool Claude asked for, as the panel shows it: with a chip, its changes and, if it needs one, the user's yes. */
  tool(name: string, input: unknown): Promise<ToolOutcome>;
  /**
   * Takes what the user has sent while this answer runs, to be handed to Claude now, and shows it in the answer: the words, and the text of
   * what is attached to them, or ''. max: only a text of so many characters can be handed over. Null when there is nothing, after Stop, or
   * when it cannot be handed over so: it then goes on waiting.
   */
  guidance(max?: number): { text: string; files: string; attached: readonly Attached[] } | null;
  /** Adds what a request cost, in dollars, and the size of the conversation after it, in tokens, when known. */
  spent(cost: number, context?: number): void;
}

/** A way of asking Claude (Strategy): runs one answer to its end, and never throws. */
export interface Asker { answer(turn: Turn): Promise<void> }

/** One question of an errand: the text shown for it, what is sent, made when its turn comes, a note from the app after its answer, if any, and the files attached. */
export interface ErrandStep { shown: string; sent(): string; closing?: string; files?: readonly Attached[] }

/** What the loop is given. stream and settings ask with the API key; plan, if it gives an Asker, is used instead. */
export interface LoopParts {
  stream: Streamer; runTool: ToolRunner; settings(): AskSettings; store: ConversationStore;
  /** The way of asking on the user's Claude plan, when the assistant uses it now; null when it uses the key (decision 55). */
  plan?(): Asker | null;
  /** The state of the UI, sent at the start of each question (decision 11). */
  describeUi(): string;
  /** Called when an answer ends, however it ends, before it is kept: where the answer's changes become one undo step (decision 51). */
  ended?(): void;
  /** Called with guidance that was never read, as the answer was stopped or failed, so that nothing typed is lost. */
  unread?(text: string, files: readonly Attached[]): void;
  /** Called with files that become part of the conversation, to be kept for reading again. */
  attached?(files: readonly Attached[]): void;
  /** A file of the conversation by its name, once those kept before are read back (ready): the bytes of pictures and PDF files are put in as a request is made. */
  files?: { get(name: string): Attached | undefined; ready(): Promise<void> };
  /** Called when a request was refused with web search and answered without it: the organization does not allow it (decision 53). */
  webSearchRefused?(): void;
}

/** How many rounds of tools one answer may use, so that it cannot run away. */
export const MAX_ROUNDS = 25;
/** How many times in a row an answer that could not be read is asked for again. */
const MAX_RETRIES = 2;
/** The longest answer of one request, in tokens. */
const MAX_TOKENS = 32_000;

/** What the panel shows while an answer comes: the answer so far, with what it is doing now while a tool runs, or null when none is running. */
export type LiveAnswer = (ShownEntry & { doing?: string }) | null;

/**
 * The request for the conversation so far: cached system prompt and tools, adaptive thinking, the effort chosen, compaction and fallbacks,
 * each only where the model takes it.
 */
export function requestFor(api: BetaMessageParam[], s: AskSettings): BetaMessageStreamParams {
  const { can } = s.model;
  const search = !s.webSearch || !can.webSearch ? null : can.webSearch === 'new' ? WEB_SEARCH_TOOL : BASIC_SEARCH_TOOL;
  return {
    model: s.model.id, max_tokens: Math.min(MAX_TOKENS, can.maxTokens),
    system: [{ type: 'text', text: s.system, cache_control: { type: 'ephemeral' } }],
    tools: search ? [...(s.tools ?? []), search] : s.tools, messages: messagesFor(api, can),
    // Thinking tied to a conversation that has changed since is left out, not refused: web search may have been switched, or the app be a newer
    // one than the conversation was begun with, and so its tools
    ...(can.adaptive ? { thinking: { type: 'adaptive' as const, ...(can.updates ? { display: 'updates' as const } : {}), ...(can.binding ? { block_binding: { prefix_mismatch_behavior: 'drop_block' as const } } : {}) } } : {}),
    ...(can.effort ? { output_config: { effort: s.effort } } : {}),
    // The newest message is cached too, so the next request reads the whole conversation so far from the cache
    cache_control: { type: 'ephemeral' },
    ...(can.compaction ? { context_management: { edits: [{ type: 'compact_20260112' as const, trigger: { type: 'input_tokens' as const, value: COMPACT_AT } }] } } : {}),
    betas: [
      ...(can.compaction ? ['compact-2026-01-12' as const] : []), ...(can.fallback ? ['server-side-fallback-2026-07-01' as const] : []),
      ...(can.updates ? ['thinking-display-updates-2026-08-18' as const] : []), ...(can.binding ? ['thinking-binding-controls-2026-08-01' as const] : []),
    ],
    ...(can.fallback ? { fallbacks: 'default' as const } : {}),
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
    case 'read_file': return `Read the file${of('file')}`;
    default: return `Used ${name}`;
  }
}

/** The conversation loop (state and behaviour). The panel reads `live` and `running`, and calls ask and stop. */
export class AssistantLoop {
  #live: LiveAnswer = null;
  #abort: AbortController | null = null;
  /** Resolves when the answers running have ended. */
  #ended: Promise<void> = Promise.resolve();
  #decide: ((yes: boolean) => void) | null = null;
  readonly #listeners = new Set<() => void>();
  /** What the user sent while an answer runs and Claude has not read. */
  readonly guidance = new GuidanceQueue();

  constructor(private readonly parts: LoopParts) {}

  /** The answer coming now, or null. */
  get live(): LiveAnswer { return this.#live; }
  /** Whether an answer is running. */
  get running() { return this.#abort !== null; }

  /** Calls fn on every change; returns the call that stops it. */
  subscribe = (fn: () => void) => { this.#listeners.add(fn); return () => { this.#listeners.delete(fn); }; };

  /** Stops the answer running: what it said so far is kept. */
  stop() { this.#abort?.abort(); this.decide(false); }

  /** Whether an approval is waiting for the user. */
  get asking() { return this.#decide !== null; }

  /** The user's answer to the approval waiting, if any. */
  decide(yes: boolean) {
    const d = this.#decide;
    this.#decide = null;
    d?.(yes);
  }

  /** Takes what the user sends: a question, or guidance for the answer that runs. */
  async send(text: string, files: readonly Attached[] = []): Promise<void> {
    if (this.running) this.guidance.add(text, files);
    else await this.ask(text, files);
  }

  /** Asks a question and runs the answer to its end. Does nothing while another answer runs. */
  async ask(question: string, files: readonly Attached[] = []): Promise<void> {
    const text = question.trim();
    if (text) await this.run([{ shown: text, sent: () => text, files }]);
  }

  /**
   * Asks a question of the conversation again in other words, with the files it had: it takes the place of itself and of all after it. An
   * answer that runs is stopped first. Does nothing for one that cannot be asked again (beforeQuestion). See decision 81.
   */
  async resend(entry: ShownEntry, text: string): Promise<void> {
    const words = text.trim(), { store, files: kept } = this.parts;
    if (!words || !beforeQuestion(store.get(), entry)) return;
    if (this.running) { this.stop(); await this.#ended; }
    await kept?.ready();
    const before = beforeQuestion(store.get(), entry), names = questionFiles(entry);
    if (!before || this.running) return;
    const files = names.flatMap(n => kept?.get(n) ?? []);
    store.set(before);
    await this.run([{
      shown: words, sent: () => words, files,
      ...(files.length < names.length ? { closing: 'A file that was attached to this message is not in this browser any more, so it was asked without it.' } : {}),
    }]);
  }

  /**
   * Asks several questions one after another, of which all changes are one undo step. A question that fails, or Stop, ends them. Does
   * nothing while another answer runs. Guidance that no answer took is asked last, within the same undo step.
   */
  run(steps: readonly ErrandStep[]): Promise<void> {
    return this.running ? Promise.resolve() : (this.#ended = this.#run(steps));
  }

  async #run(steps: readonly ErrandStep[]): Promise<void> {
    const abort = new AbortController();
    this.#abort = abort;
    try {
      let well = true;
      for (const s of steps) if (!(well = await this.#step(s, abort))) break;
      for (let more: Said | null; well && (more = this.guidance.take());) { const { text, files } = more; well = await this.#step({ shown: text, sent: () => text, files }, abort); }
    } finally {
      this.parts.ended?.();
      this.#abort = null;
      const unread = this.guidance.take();
      if (unread) this.parts.unread?.(unread.text, unread.files);
      this.#show(null);
    }
  }

  /** Asks one question and keeps its answer. Returns whether it ended well. */
  async #step(step: ErrandStep, abort: AbortController): Promise<boolean> {
    const { store } = this.parts, appState = this.parts.describeUi();
    // Guidance that came after the last tool of the question before goes along with this one
    const said = this.guidance.take(), text = said ? `${step.sent()}${ADDED}${said.text}` : step.sent();
    const own = step.files ?? [], all = [...own, ...said?.files ?? []], files = attachmentsText(all);
    this.#keep(all);
    const plan = this.parts.plan?.() ?? null;
    // Pictures go with each request again: without them, the messages cannot be sent as they were
    const referred = plan ? [] : filesReferred(store.get().api), lost = referred.length > 0 && await this.#anyGone(referred), before = lost ? { ...store.get(), api: [], context: 0 } : store.get();
    const api: BetaMessageParam[] = [...before.api, {
      role: 'user',
      content: [{ type: 'text', text: `${STATE_START}\n${appState}\n</app_state>` }, ...fileBlocks(all), { type: 'text', text }],
    }];
    const asked: ShownEntry = { role: 'user', parts: [{ kind: 'text', text: step.shown }, ...fileParts(own), ...(said ? [{ kind: 'guidance' as const, text: said.text }, ...fileParts(said.files)] : [])] };
    store.set({ ...before, api, shown: [...before.shown, asked] });
    store.keepQuestion();
    const answer: ShownPart[] = [];
    const began = Date.now();
    let cost = 0, streamed = '', failed = false, next: string[] = [], doing: string | undefined;
    const show = () => this.#show({ role: 'assistant', parts: streamed ? [...answer, { kind: 'text', text: streamed }] : [...answer], cost, doing });
    const turn: Turn = {
      api, shown: before.shown, question: files ? `${files}\n\n${text}` : text, files: all, appState, signal: abort.signal,
      streaming: t => { streamed = splitNext(t, true).text; show(); },
      // Takes the place of the text streamed, with no redraw of its own: what is drawn stays the same
      text: t => {
        const s = splitNext(t);
        streamed = '';
        if (s.next.length) next = s.next;
        if (s.text.trim()) answer.push({ kind: 'text', text: s.text });
      },
      note: (t, problem = false) => { failed ||= problem; answer.push({ kind: 'note', text: t, problem }); show(); },
      chip: t => { answer.push({ kind: 'tool', text: t }); show(); },
      withdraw: () => { streamed = ''; next = []; answer.splice(0, answer.length, ...answer.filter(p => p.kind !== 'text')); show(); },
      tool: async (name, input) => {
        // Next steps written before more work are not the answer's own
        next = [];
        doing = doingText(name);
        show();
        try { return await this.#tool(name, input, abort.signal, answer, show); } finally { doing = undefined; show(); }
      },
      guidance: max => {
        const g = abort.signal.aborted ? null : this.guidance.take(max);
        if (!g) return null;
        this.#keep(g.files);
        answer.push({ kind: 'guidance', text: g.text }, ...fileParts(g.files));
        show();
        return { text: g.text, files: attachmentsText(g.files, max === undefined ? undefined : max - g.text.length), attached: g.files };
      },
      spent: (c, context) => { cost += c; if (context !== undefined) store.set({ ...store.get(), context }); },
    };
    if (lost) turn.note('A picture or PDF file of this conversation is not in this browser any more, so the assistant starts afresh from here.');
    show();
    try {
      await (plan ?? this.#api).answer(turn);
      if (step.closing && !failed && !abort.signal.aborted) turn.note(step.closing);
    } finally {
      const now = store.get(), well = !failed && !abort.signal.aborted;
      store.set({ api, shown: [...now.shown, { role: 'assistant', parts: answer, cost, ms: Date.now() - began, ...(well ? { next } : {}) }], cost: now.cost + cost, context: now.context ?? 0 });
      if (store.save()) store.set(withNote(store.get(), 'The conversation grew too large to keep whole; the assistant starts afresh from here.'));
    }
    return !failed && !abort.signal.aborted;
  }

  /** Hands files that are now part of the conversation to whoever keeps them. */
  #keep(files: readonly Attached[]) { if (files.length) this.parts.attached?.(files); }

  /** Whether any of these files is not kept any more. */
  async #anyGone(names: readonly string[]): Promise<boolean> {
    await this.parts.files?.ready();
    return names.some(n => !this.parts.files?.get(n));
  }

  /** Runs a tool with an approval card when it asks the user's yes, and adds its chip and changes to the answer. */
  async #tool(name: string, input: unknown, signal: AbortSignal, answer: ShownPart[], show: () => void): Promise<ToolOutcome> {
    const approve: Approve = question => {
      if (signal.aborted) return Promise.resolve(false);
      const card: ShownPart & { kind: 'approval' } = { kind: 'approval', text: question };
      answer.push(card);
      const answered = new Promise<boolean>(res => {
        this.#decide = yes => { card.answer = yes ? 'yes' : 'no'; show(); res(yes); };
      });
      show();
      return answered;
    };
    const r = await this.#outcome(name, input, approve, signal);
    // A failed call says nothing in the panel: Claude corrects it and tries again
    const chip = r.chip ?? (r.error ? null : toolText(name, input));
    if (chip) answer.push({ kind: 'tool', text: chip });
    for (const c of r.changes ?? []) answer.push({ kind: 'change', ...c });
    show();
    return r;
  }

  /**
   * Runs a tool. One that fails in a way it did not foresee tells Claude so, as every call must get a result: a conversation with a call
   * left unanswered would have every later question refused.
   */
  async #outcome(name: string, input: unknown, approve: Approve, signal: AbortSignal): Promise<ToolOutcome> {
    try { return await this.parts.runTool(name, input, approve, signal); } catch (e) {
      console.error(`The assistant's tool ${name} failed`, e);
      return { text: `${name} failed because of a fault in the app, not in what you gave it. Some of it may have been done: look before you go on, and tell the user if it cannot be done.`, error: true };
    }
  }

  /** Asks with the API key: request after request, until Claude is done with tools (decisions 7 and 49). */
  readonly #api: Asker = { answer: turn => this.#apiAnswer(turn) };

  async #apiAnswer(turn: Turn): Promise<void> {
    const { api } = turn;
    let streamed = '';
    // without: web search is left out after a request with it was refused, to find out whether it was the cause
    for (let round = 0, retries = 0, without = false; ; ) {
      const settings = this.parts.settings(), searching = !!settings.webSearch && !without;
      let msg: BetaMessage;
      try {
        msg = await this.parts.stream(requestFor(withBytes(api, n => this.parts.files?.get(n)), { ...settings, webSearch: searching }), turn.signal, t => { streamed += t; turn.streaming(streamed); });
        retries = 0;
        if (without) {
          without = false;
          this.parts.webSearchRefused?.();
          turn.note('Your organization does not allow web search with this key, so the assistant answered without it. An admin can allow it in the Claude Console.');
        }
      } catch (e) {
        streamed = '';
        turn.streaming('');
        const f = e instanceof AskFailure ? e : new AskFailure({ offline: true });
        if (f.how === 'garbled' && retries++ < MAX_RETRIES) continue;
        // A request refused as not allowed, or not valid, with web search may be refused for it alone: asked once more without it
        if (searching && f.how === 'failed' && (f.failure.status === 400 || f.failure.status === 403)) { without = true; continue; }
        const last = api.length - 1;
        if (f.how === 'failed' && (f.failure.status === 400 || f.failure.status === 413) && filesReferred([api[last]]).length) {
          // Never answered, so it can still change; left as it is, it would have every later question refused too
          api[last] = withoutFiles(api[last]);
          turn.note('The question was not accepted with the picture or PDF file attached. A PDF file may have too many pages: attach only those it is about, and ask again.', true);
          return;
        }
        turn.note(f.how === 'stopped' ? 'Stopped.' : f.how === 'garbled' ? 'The answer could not be read. Ask again.' : problemText(f.failure), f.how !== 'stopped');
        return;
      }
      streamed = '';
      turn.spent(requestCost(msg.usage, settings.model), contextOf(msg.usage));
      took(msg.content, turn);
      const uses = msg.content.filter((b): b is Extract<BetaContentBlock, { type: 'tool_use' }> => b.type === 'tool_use');
      // A refused answer is not kept: it may end in a tool call cut off mid-way, which could never be answered
      if (msg.stop_reason === 'refusal') { turn.note('The assistant declined to answer this. Try asking in another way.', true); return; }
      if (msg.stop_reason === 'max_tokens' && uses.length) { turn.note('The answer grew too long and was cut off. Ask for less at a time.', true); return; }
      api.push({ role: 'assistant', content: msg.content });
      if (msg.stop_reason === 'model_context_window_exceeded') { turn.note('The conversation is too long to go on. Clear it to start afresh.', true); return; }
      if (msg.stop_reason === 'pause_turn') continue;
      if (msg.stop_reason !== 'tool_use' || !uses.length) {
        if (msg.stop_reason === 'max_tokens') turn.note('The answer was cut off at its greatest length.');
        return;
      }
      // One after another, as each may change what the next reads; every call gets its result, even after Stop, so that the conversation stays whole
      const results: BetaToolResultBlockParam[] = [];
      for (const u of uses) {
        const r = await turn.tool(u.name, u.input);
        results.push({ type: 'tool_result', tool_use_id: u.id, content: r.text, ...(r.error ? { is_error: true } : {}) });
      }
      // After the results, as the API wants them first. In the last round nobody would read it: it is asked next
      // While a search runs on the server the results must stand alone, so what the user sent goes on waiting
      const said = ++round < MAX_ROUNDS && !serverAtWork(msg.content) ? turn.guidance() : null;
      api.push({ role: 'user', content: [...results, ...(said ? [...fileBlocks(said.attached), { type: 'text' as const, text: said.text }] : [])] });
      if (round >= MAX_ROUNDS) { turn.note(`Stopped after ${MAX_ROUNDS} rounds of tools. Ask again to go on.`); return; }
    }
  }

  #show(a: LiveAnswer) { this.#live = a; this.#listeners.forEach(fn => fn()); }
}

/** What the API writes in place of a remark that was cut off. */
const CUT_OFF = 'This part of the response was interrupted before it finished.';

/** Adds what a message says to the answer: its text, its remarks between tool calls, its web searches, and a note when the older conversation was summarised. */
function took(content: readonly BetaContentBlock[], turn: Turn) {
  for (const b of content) {
    if (b.type === 'text') turn.text(b.text);
    else if (b.type === 'thinking') { if (b.thinking.trim() && b.thinking.trim() !== CUT_OFF) turn.text(b.thinking); }
    else if (b.type === 'server_tool_use' && b.name === 'web_search') {
      const q = (b.input as { query?: unknown } | null)?.query;
      turn.chip(typeof q === 'string' ? `Searched the web for “${q}”` : 'Searched the web');
    }
    else if (b.type === 'compaction') turn.note('The assistant summarised the older part of the conversation to keep it short.');
  }
}

/** The conversation with a note from the app at its end. */
const withNote = (c: Conversation, text: string): Conversation => ({ ...c, shown: [...c.shown, { role: 'assistant', parts: [{ kind: 'note', text }] }] });
