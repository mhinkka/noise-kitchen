import type { BetaMessageParam } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { describe, expect, it } from 'vitest';
import { messagesFor, serverAtWork } from '../../../src/core/ai/messagesFor';
import { modelFrom } from '../../../src/core/ai/models';

const can = (id: string) => modelFrom({ id }).can;
const TALK = [
  { role: 'user', content: 'Old' },
  { role: 'assistant', content: [{ type: 'compaction', content: 'They made a song.' }, { type: 'fallback', from: { model: 'a' }, to: { model: 'b' } }, { type: 'text', text: 'Done.' }] },
  { role: 'user', content: 'New' },
] as unknown as BetaMessageParam[];

describe('the conversation for another model', () => {
  it('is sent as it is to one that takes all of it', () => { expect(messagesFor(TALK, can('claude-opus-5-6'))).toBe(TALK); });
  it('leaves out the marks of a fallback where there is none', () => {
    expect((messagesFor(TALK, can('claude-haiku-5-5'))[1].content as { type: string }[]).map(b => b.type)).toEqual(['compaction', 'text']);
  });
  it('tells the summary in words to one that knows no summaries, in the place of what it sums up', () => {
    const sent = messagesFor(TALK, can('claude-haiku-4-5'));
    expect(sent).toHaveLength(3);
    expect(sent[0]).toMatchObject({ role: 'user', content: expect.stringContaining('They made a song.') });
    expect(sent[1].content).toEqual([{ type: 'text', text: 'Done.' }]);
    expect(TALK[1].content).toHaveLength(3);
  });
  it('sees a search that has not ended', () => {
    const search = { type: 'server_tool_use', id: 's1', name: 'web_search' };
    expect(serverAtWork([search, { type: 'tool_use' }])).toBe(true);
    expect(serverAtWork([search, { type: 'web_search_tool_result', tool_use_id: 's1' } as { type: string }])).toBe(false);
  });
});
