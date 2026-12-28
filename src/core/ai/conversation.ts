// The conversation with the assistant: the messages as sent to the API, kept unchanged as the API needs them back, and what the panel shows
// beside them. Kept under a size limit for localStorage, by leaving out what comes before a compaction block, which the API leaves out anyway.
// See decision 9 of docs/ai-plan.md.
import type { Attached, FileKind } from './attachments';
import { filesReferred } from './fileBlocks';
import { tidyNext } from './nextSteps';
import type { Change } from './operations';
import type { BetaMessageParam } from '@anthropic-ai/sdk/resources/beta/messages/messages';

/**
 * A piece of what the panel shows: Claude's text (Markdown), a tool it used, a note from the app (such as an error), a change it made to the
 * song, a question for the user's yes, with their answer once given, or what the user sent while Claude worked, where Claude read it, or a file
 * attached to what stands before it, by its name (text).
 */
export type ShownPart = { kind: 'text'; text: string } | { kind: 'tool'; text: string } | { kind: 'note'; text: string; problem?: boolean } | ({ kind: 'change' } & Change)
  | { kind: 'approval'; text: string; answer?: 'yes' | 'no' } | { kind: 'guidance'; text: string } | { kind: 'file'; text: string; file: FileKind };

/** Files as the panel shows them. */
export const fileParts = (files: readonly Attached[]): ShownPart[] => files.map(f => ({ kind: 'file', text: f.name, file: f.kind }));

/**
 * One entry of the panel: what the user asked, or Claude's answer with what it cost and how long it took, in ms. next: the next steps it
 * offered (core/ai/nextSteps.ts), there only if it ended well; empty if it offered none.
 */
export interface ShownEntry { role: 'user' | 'assistant'; parts: ShownPart[]; cost?: number; ms?: number; next?: string[] }

/**
 * The whole conversation as kept. cost: of every answer so far, in US dollars; context: its size in tokens after the latest request
 * (core/ai/context.ts), 0 or none before any.
 */
export interface Conversation { api: BetaMessageParam[]; shown: ShownEntry[]; cost: number; context?: number }

/** An empty conversation. */
export const emptyConversation = (): Conversation => ({ api: [], shown: [], cost: 0, context: 0 });

/** The most a kept conversation may take, in characters of JSON: about 1 MB, leaving localStorage room for the song. */
export const MAX_KEPT = 1_000_000;
/** How many entries of the panel are kept. */
const MAX_SHOWN = 300;

/** Stands first in the messages kept after a compaction: the API wants a user message first, and leaves it out with the rest. */
export const SUMMARISED = '(The earlier conversation is summarised below.)';

/** Whether a message holds a compaction block. */
const compacted = (m: BetaMessageParam) => Array.isArray(m.content) && m.content.some(b => b.type === 'compaction');

/**
 * The conversation made small enough to keep: the messages from the latest compaction on, and the newest entries of the panel.
 * If the messages are still too large, they start afresh (the panel keeps its entries), which `restarted` says.
 */
export function forKeeping(c: Conversation, max = MAX_KEPT): { kept: Conversation; restarted: boolean } {
  let api = c.api;
  const last = api.reduce((at, m, i) => (compacted(m) ? i : at), -1);
  if (last > 0) api = [{ role: 'user', content: SUMMARISED }, ...api.slice(last)];
  let shown = c.shown.slice(-MAX_SHOWN);
  const size = () => JSON.stringify({ api, shown }).length;
  while (size() > max && shown.length > 2) shown = shown.slice(Math.ceil(shown.length / 4));
  const restarted = size() > max;
  if (restarted) api = [];
  // Messages started afresh are no longer read: the context is empty again
  return { kept: { api, shown, cost: c.cost, context: restarted ? 0 : c.context ?? 0 }, restarted };
}

/** The names of the files a conversation speaks of, in the panel or in its messages. */
export const filesNamed = (c: Conversation) => new Set([...c.shown.flatMap(e => e.parts.flatMap(p => (p.kind === 'file' ? [p.text] : []))), ...filesReferred(c.api)]);

/** What the panel says, and what Claude is told, of an answer that never ended, as the page was closed meanwhile. */
const CUT = 'The page closed or loaded again before this answer was finished. What it had changed is still there, and Undo takes it back. Ask again to go on.';
const CUT_TOLD = '(The page closed before I could finish this answer. Some of its changes may have been made: I must read the song before going on.)';

/** A conversation whose last question has no answer, as it was kept when it was asked, with a note in the place of one. */
function withCutAnswer(c: Conversation): Conversation {
  if (c.shown.at(-1)?.role !== 'user') return c;
  return { ...c, shown: [...c.shown, { role: 'assistant', parts: [{ kind: 'note', text: CUT, problem: true }] }], api: c.api.at(-1)?.role === 'user' ? [...c.api, { role: 'assistant', content: CUT_TOLD }] : c.api };
}

/** A conversation read back from storage, or an empty one for anything broken or old. */
export function readConversation(raw: unknown): Conversation {
  if (!raw || typeof raw !== 'object') return emptyConversation();
  const r = raw as Partial<Conversation>;
  if (!Array.isArray(r.api) || !Array.isArray(r.shown)) return emptyConversation();
  const api = r.api.filter((m): m is BetaMessageParam => !!m && (m.role === 'user' || m.role === 'assistant') && (typeof m.content === 'string' || Array.isArray(m.content)));
  const shown = r.shown.filter((e): e is ShownEntry => !!e && (e.role === 'user' || e.role === 'assistant') && Array.isArray(e.parts))
    .map(({ next, ...e }) => (Array.isArray(next) ? { ...e, next: tidyNext(next.filter(n => typeof n === 'string')) } : e));
  // The API wants a user message first; messages that do not start so are not sent again
  const sent = api[0]?.role === 'user' ? api : [];
  return withCutAnswer({
    api: sent, shown, cost: typeof r.cost === 'number' && r.cost >= 0 ? r.cost : 0,
    context: sent.length && typeof r.context === 'number' && r.context >= 0 ? r.context : 0,
  });
}
