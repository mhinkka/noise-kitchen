// The one place that talks to the Claude API, with the official SDK. Only aiKey.ts loads it, when the user gives a key, so that nothing of it
// runs for those who never do. The key is the user's own, used from their own browser, which is the case `dangerouslyAllowBrowser` is for.
import Anthropic, { APIConnectionError, APIError, APIUserAbortError } from '@anthropic-ai/sdk';
import { AskFailure, type ApiFailure } from '../../core/ai/apiProblems';
import { modelFrom, type ClaudeModel } from '../../core/ai/models';
import type { KeyCheck } from './aiKey';
import type { Streamer } from './assistantLoop';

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
    const models: ClaudeModel[] = [];
    for await (const m of clientFor(key).models.list({ limit: 100 })) models.push(modelFrom(m));
    return { ok: true, models };
  } catch (err) {
    return { ok: false, failure: failureOf(err) };
  }
}

/** An error of a request as the loop is told it: stopped by the user, not readable (worth asking again), or a failure of the API. */
function askFailureOf(err: unknown, signal: AbortSignal): AskFailure {
  if (signal.aborted || err instanceof APIUserAbortError) return new AskFailure({}, 'stopped');
  if (err instanceof APIError || err instanceof APIConnectionError) return new AskFailure(failureOf(err));
  // Anything else is an answer the SDK could not read, such as a tool input that is not JSON
  return new AskFailure({}, 'garbled');
}

/** Asks Claude with the key given at the moment of asking, streaming its text. The key is read each time and never kept here. */
export const streamWith = (key: () => string | null): Streamer => async (params, signal, onText) => {
  const k = key();
  if (!k) throw new AskFailure({ status: 401, type: 'authentication_error' });
  try {
    const stream = clientFor(k).beta.messages.stream(params, { signal });
    stream.on('text', onText);
    return await stream.finalMessage();
  } catch (err) {
    throw askFailureOf(err, signal);
  }
};

