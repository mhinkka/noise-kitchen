// What went wrong with a request to Claude, told in plain words. Problems are told apart by the status, the error's type and its code,
// never by the wording of the message, which can change. See decision 7 of docs/ai-plan.md.

/** What is known of a failed request: the HTTP status, the error's `type` and `error.details.error_code`, or that no answer came at all. */
export interface ApiFailure { status?: number; type?: string | null; code?: string | null; offline?: boolean }

/** The kinds of problem the user is told about apart. */
export type ProblemKind = 'offline' | 'key' | 'forbidden' | 'credit' | 'spendLimit' | 'tooMany' | 'busy' | 'model' | 'other';

/** What the user is told for each kind. */
const SAID: Record<ProblemKind, string> = {
  offline: 'The assistant could not be reached. Check the internet connection, then try again.',
  key: 'The Claude API does not accept this key. Check it, or enter another.',
  forbidden: 'This key is not allowed to do this. Check its permissions in the Claude Console.',
  credit: 'Your Claude account has no credit left. Add some in the Claude Console, then ask again.',
  spendLimit: 'Your Claude account has reached its monthly spending limit. Raise it in the Claude Console, or wait until it resets.',
  tooMany: 'The assistant is getting too many requests from your key. Wait a moment and ask again.',
  busy: 'The assistant is busy right now. Try again in a little while.',
  model: 'The chosen model is not offered to your key. Choose another in Settings → Assistant, then ask again.',
  other: 'Something went wrong in asking the assistant. Try again in a little while.',
};

/** The kind of a failure. */
export function problemKind(f: ApiFailure): ProblemKind {
  if (f.offline || f.status === undefined) return 'offline';
  if (f.status === 401 || f.type === 'authentication_error') return 'key';
  if (f.status === 402 || f.type === 'billing_error') return 'credit';
  if (f.status === 403 || f.type === 'permission_error') return 'forbidden';
  if (f.status === 429 || f.type === 'rate_limit_error') return f.code === 'enforced_spend_limit_reached' ? 'spendLimit' : 'tooMany';
  if (f.status === 529 || f.type === 'overloaded_error') return 'busy';
  if (f.status === 404 || f.type === 'not_found_error') return 'model';
  return 'other';
}

/** What the user is told of a failure. */
export const problemText = (f: ApiFailure) => SAID[problemKind(f)];

/**
 * A request that did not end in an answer. stopped: the user pressed Stop; garbled: the answer could not be read (a tool input that is not
 * JSON, or a connection dropped mid-answer), which is worth asking again; otherwise `failure` says what went wrong.
 */
export class AskFailure extends Error {
  constructor(readonly failure: ApiFailure, readonly how: 'stopped' | 'garbled' | 'failed' = 'failed') { super(how); }
}

