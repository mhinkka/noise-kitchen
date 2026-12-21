// How much of the conversation the assistant reads with each question (its context), told from the tokens the API reports, against the size
// at which the API summarises the older part (compaction). The panel shows it as a gauge, so that the user sees a long conversation grow and
// knows when it will be summarised. See decision 54.
import type { TokenCounts, UsageReport } from './cost';

/** The size of the conversation at which the API summarises its older part, in input tokens (its least is 50,000). */
export const COMPACT_AT = 100_000;

/** The tokens of one step: all it read, cached or not, and what it wrote, which the next question reads too. */
const sizeOf = (u: TokenCounts) => u.input_tokens + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + u.output_tokens;

/** The size of the conversation after a request, in tokens: its last step's, as a compaction makes the steps after it smaller. */
export const contextOf = (u: UsageReport) => sizeOf(u.iterations?.length ? u.iterations[u.iterations.length - 1] : u);

/** A size in tokens as the panel shows it: "850", "12K", "1.2M". */
export function tokensText(n: number): string {
  if (n < 1000) return String(Math.round(n));
  if (n < 1e6) return `${Math.round(n / 100) / 10}K`.replace('.0K', 'K');
  return `${Math.round(n / 1e5) / 10}M`;
}

/** How full the conversation is, from 0 to 1, against the size at which it is summarised. */
export const contextShare = (n: number) => Math.min(1, Math.max(0, n / COMPACT_AT));
