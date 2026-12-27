// The user's Claude API key, held in memory for this session only, and whether the assistant is on (an Observer store). The key is never written
// anywhere: not to localStorage, IndexedDB, songs, files, links or the undo history, and a reload forgets it. Every part of the assistant shows
// nothing, and makes no request, while there is no checked key. See decisions 2 and 3 of docs/ai-plan.md.
import { useSyncExternalStore } from 'react';
import { problemText, type ApiFailure } from '../../core/ai/apiProblems';
import type { ClaudeModel } from '../../core/ai/models';

/** What checking a key found: the models the account lists, newest first, or why it failed. */
export type KeyCheck = { ok: true; models: ClaudeModel[] } | { ok: false; failure: ApiFailure };

/** How a key is checked (Strategy): with a request that costs nothing. Tests give one that answers at once. */
export type KeyChecker = (key: string) => Promise<KeyCheck>;

/** Where the assistant stands. models: those the account lists, null when unknown; problem: what the last check found wrong, in plain words. */
export type AiKeyState =
  | { status: 'none'; problem?: string }
  | { status: 'checking' }
  | { status: 'ready'; models: ClaudeModel[] | null };

/** The shape a key has: Anthropic's start with `sk-ant-`. Anything else is refused before it is sent anywhere. */
export const looksLikeKey = (key: string) => /^sk-ant-[\w-]{20,}$/.test(key.trim());

/** The key in memory and the state of the assistant, with subscribers (Observer). */
export class AiKeyStore {
  /** A private field, so that the key is not in what the store shows when it is logged or turned into JSON. */
  #key: string | null = null;
  #state: AiKeyState = { status: 'none' };
  /** Counts the checks, so that the answer to an older one, or one after Forget, is ignored. */
  #round = 0;
  readonly #listeners = new Set<() => void>();
  readonly #check: KeyChecker;

  constructor(check: KeyChecker) { this.#check = check; }

  /** Where the assistant stands now. */
  get state(): AiKeyState { return this.#state; }

  /** Whether the assistant is on: a key was given and accepted. */
  get on() { return this.#state.status === 'ready'; }

  /** The key, for the code that calls the API; null while the assistant is off. Never show it, store it or log it. */
  key(): string | null { return this.on ? this.#key : null; }

  /** Calls fn on every change; returns the call that stops it. */
  subscribe = (fn: () => void) => { this.#listeners.add(fn); return () => { this.#listeners.delete(fn); }; };

  /** Checks a key with a free request, and turns the assistant on with it if Claude accepts it. Resolves to whether it did. */
  async give(raw: string): Promise<boolean> {
    const key = raw.trim(), round = ++this.#round;
    this.#key = null;
    if (!looksLikeKey(key)) {
      this.#set({ status: 'none', problem: 'That does not look like a Claude API key: those start with sk-ant-. Copy the whole key from the Claude Console.' });
      return false;
    }
    this.#set({ status: 'checking' });
    let found: KeyCheck;
    try { found = await this.#check(key); } catch { found = { ok: false, failure: { offline: true } }; }
    if (round !== this.#round) return false;
    if (!found.ok) { this.#set({ status: 'none', problem: problemText(found.failure) }); return false; }
    this.#key = key;
    this.#set({ status: 'ready', models: found.models.length ? found.models : null });
    return true;
  }

  /** Takes the key out of memory at once, and turns the assistant off. */
  forget() {
    this.#round++;
    this.#key = null;
    this.#set({ status: 'none' });
  }

  #set(s: AiKeyState) { this.#state = s; this.#listeners.forEach(fn => fn()); }
}

/** Checks a key with the official SDK, loaded only when a key is given, so that nothing of it runs for those who never give one. */
const checkWithSdk: KeyChecker = async key => (await import('./claudeClient')).checkKey(key);

/** The app's one key store. */
export const aiKey = new AiKeyStore(checkWithSdk);

/** Where the assistant stands, redrawn when that changes. */
export const useAiKey = () => useSyncExternalStore(aiKey.subscribe, () => aiKey.state);
