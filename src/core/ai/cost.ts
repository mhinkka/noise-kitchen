// What an answer costs, estimated from the tokens the API reports and the prices of the model in core/ai/models.ts. See decision 7 of docs/ai-plan.md.
import type { ClaudeModel } from './models';

/** The token counts of one request, or of one step of it (usage.iterations: a compaction, a fallback). */
export interface TokenCounts {
  input_tokens: number; output_tokens: number;
  cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null;
}

/** What the API reports of a request: its totals, and its steps when there were several, which are then what is billed. */
export interface UsageReport extends TokenCounts {
  iterations?: readonly TokenCounts[] | null;
  /** The searches of the web made on the server, billed apart from the tokens. */
  server_tool_use?: { web_search_requests?: number | null } | null;
}

/** What one web search costs in US dollars, besides the tokens of its results: $10 per 1,000 searches, as Anthropic's prices give it. */
export const WEB_SEARCH_PRICE = 0.01;

/** Writing to the cache costs a quarter more than plain input. */
const CACHE_WRITE = 1.25;

/** The cost of some tokens in US dollars at a model's prices, 0 when those are not known. */
const costOf = (u: TokenCounts, { price: m }: ClaudeModel) => (!m ? 0 :
  (u.input_tokens * m.input + (u.cache_creation_input_tokens ?? 0) * m.input * CACHE_WRITE
    + (u.cache_read_input_tokens ?? 0) * m.cached + u.output_tokens * m.output) / 1e6);

/** The estimated cost of a request in US dollars: the sum of its steps when it reports them, else its totals, and its web searches. */
export const requestCost = (u: UsageReport, m: ClaudeModel) =>
  (u.iterations?.length ? u.iterations.reduce((sum, step) => sum + costOf(step, m), 0) : costOf(u, m))
  + (u.server_tool_use?.web_search_requests ?? 0) * WEB_SEARCH_PRICE;

/**
 * A typical answer that changes something in the song, for comparing models: about four requests, each reading the 17,000 tokens of the app's
 * tools and instructions from the cache, with the question, what the tools told, and what the assistant thought and wrote.
 */
const TYPICAL: TokenCounts = { input_tokens: 0, cache_creation_input_tokens: 8_000, cache_read_input_tokens: 70_000, output_tokens: 2_000 };

/** What a typical answer costs with a model, in US dollars: the same answer for every model, so that they compare. Null when its price is not known. */
export const typicalCost = (m: ClaudeModel): number | null => (m.price ? costOf(TYPICAL, m) : null);

/** A cost as the panel shows it: "$0.012", or "under $0.001". */
export const costText = (usd: number) => (usd < 0.001 ? 'under $0.001' : `$${usd < 1 ? usd.toFixed(3) : usd.toFixed(2)}`);
