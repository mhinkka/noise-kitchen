import { describe, expect, it } from 'vitest';
import { COMPACT_AT, contextOf, contextShare, tokensText } from '../../../src/core/ai/context';
import { forKeeping, readConversation } from '../../../src/core/ai/conversation';

describe('the conversation’s context', () => {
  it('counts all a request read, cached or not, and what it wrote', () => {
    expect(contextOf({ input_tokens: 100, cache_read_input_tokens: 30_000, cache_creation_input_tokens: 2000, output_tokens: 500 })).toBe(32_600);
  });
  it('takes the last step of a request that was summarised on the way', () => {
    expect(contextOf({ input_tokens: 0, output_tokens: 0, iterations: [{ input_tokens: 99_000, output_tokens: 2000 }, { input_tokens: 8000, output_tokens: 400 }] })).toBe(8400);
  });
  it('is shown short, and as a share of the size at which it is summarised', () => {
    expect([tokensText(850), tokensText(12_000), tokensText(12_340), tokensText(1_250_000)]).toEqual(['850', '12K', '12.3K', '1.3M']);
    expect([contextShare(COMPACT_AT / 4), contextShare(COMPACT_AT * 2)]).toEqual([0.25, 1]);
  });
  it('is kept with the conversation, and empty when its messages start afresh', () => {
    const c = { api: [{ role: 'user' as const, content: 'hi' }], shown: [], cost: 0.1, context: 5000 };
    expect(readConversation(JSON.parse(JSON.stringify(c))).context).toBe(5000);
    expect(readConversation({ ...c, api: [] }).context).toBe(0);
    expect(readConversation({ ...c, context: 'lots' }).context).toBe(0);
    expect(forKeeping(c).kept.context).toBe(5000);
    expect(forKeeping({ ...c, api: [{ role: 'user', content: 'x'.repeat(200) }] }, 100).kept.context).toBe(0);
  });
});
