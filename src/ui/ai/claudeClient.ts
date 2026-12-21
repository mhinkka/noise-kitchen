// The one place that talks to the Claude API, with the official SDK. Only aiKey.ts loads it, when the user gives a key, so that nothing of it
// runs for those who never do. The key is the user's own, used from their own browser, which is the case `dangerouslyAllowBrowser` is for.
import Anthropic, { APIConnectionError, APIError } from '@anthropic-ai/sdk';
import type { ApiFailure } from '../../core/ai/apiProblems';
import type { KeyCheck } from './aiKey';

/** A client for this key. It sends the key to api.anthropic.com only. */
export const clientFor = (apiKey: string) => new Anthropic({ apiKey, dangerouslyAllowBrowser: true });

/** What is known of an error the SDK threw: its status, type and code, read from the SDK's own fields, never from the message. */
export function failureOf(err: unknown): ApiFailure {
  if (err instanceof APIConnectionError) return { offline: true };
  if (err instanceof APIError) return { status: err.status, type: err.type, code: err.errorCode };
  return { offline: true };
}

/** Checks a key by listing the models it may use, a request that costs nothing. */
export async function checkKey(key: string): Promise<KeyCheck> {
  try {
    const models: string[] = [];
    for await (const m of clientFor(key).models.list({ limit: 100 })) models.push(m.id);
    return { ok: true, models };
  } catch (err) {
    return { ok: false, failure: failureOf(err) };
  }
}
