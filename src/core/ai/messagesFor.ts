// The conversation kept, as the model chosen now can take it: the user may change to an older model in the middle, which refuses blocks that
// only newer ones know. What is kept stays as it is, so changing back loses nothing. See decision 174.
import type { BetaContentBlockParam, BetaMessageParam } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import type { ModelAbilities } from './models';

/** The blocks of a message, none for one of plain text. */
const blocksOf = (m: BetaMessageParam) => (Array.isArray(m.content) ? m.content as BetaContentBlockParam[] : []);

/** Without the marks of where another model took over, which only a request that allows it may hold. */
const withoutFallbacks = (api: BetaMessageParam[]) => api.map(m => (blocksOf(m).some(b => b.type === 'fallback')
  ? { ...m, content: blocksOf(m).filter(b => b.type !== 'fallback') } as BetaMessageParam : m));

/** With the last summary the API made told in words, in the place of all before it, as the API itself reads it. */
function withSummaryTold(api: BetaMessageParam[]): BetaMessageParam[] {
  for (let i = api.length - 1; i >= 0; i--) {
    const blocks = blocksOf(api[i]), at = blocks.map(b => b.type).lastIndexOf('compaction');
    if (at < 0) continue;
    const summary = (blocks[at] as { content?: string | null }).content ?? '', rest = blocks.slice(at + 1);
    return [
      { role: 'user', content: `A summary of the conversation so far:\n\n${summary || '(It could not be summarised.)'}` },
      ...(rest.length ? [{ ...api[i], content: rest } as BetaMessageParam] : []), ...api.slice(i + 1),
    ];
  }
  return api;
}

/** The messages to send to a model that can do this. */
export function messagesFor(api: BetaMessageParam[], can: ModelAbilities): BetaMessageParam[] {
  const told = can.compaction ? api : withSummaryTold(api);
  return can.fallback ? told : withoutFallbacks(told);
}

/**
 * Whether a tool run by the server is still at work after a message. The next message may then hold only the results of the app's own tools:
 * the API refuses anything else.
 */
export function serverAtWork(content: readonly { type: string }[]): boolean {
  const done = new Set(content.flatMap(b => ('tool_use_id' in b ? [b.tool_use_id] : [])));
  return content.some(b => b.type === 'server_tool_use' && !done.has((b as unknown as { id: string }).id));
}
