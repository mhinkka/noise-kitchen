// The conversation with the assistant, kept in this browser's localStorage under modsynth.aiChat.v1 (an Observer store). It is one
// conversation for the app, never put in songs, files, links or exports, and never holds the key. See decision 9 of docs/ai-plan.md.
import { emptyConversation, forKeeping, readConversation, type Conversation } from '../../core/ai/conversation';

/** Where the conversation is kept. */
export const CHAT_KEY = 'modsynth.aiChat.v1';

/** The conversation in memory, written to storage when asked, with subscribers. */
export class ConversationStore {
  #now: Conversation | null = null;
  readonly #listeners = new Set<() => void>();

  constructor(private readonly key = CHAT_KEY) {}

  /** The conversation, read from storage the first time it is asked for. */
  get(): Conversation {
    if (!this.#now) {
      try { this.#now = readConversation(JSON.parse(localStorage.getItem(this.key) ?? 'null')); } catch { this.#now = emptyConversation(); }
    }
    return this.#now;
  }

  /** Changes the conversation in memory: what the panel shows while an answer comes. */
  set(c: Conversation) { this.#now = c; this.#tell(); }

  /** Writes it to storage, made small enough to keep. Returns whether its messages had to start afresh to fit. */
  save(): boolean {
    const { kept, restarted } = forKeeping(this.get());
    this.#now = kept;
    try { localStorage.setItem(this.key, JSON.stringify(kept)); } catch { /* a full storage keeps it in memory only */ }
    this.#tell();
    return restarted;
  }

  /** Deletes it, in memory and in storage. */
  clear() {
    this.#now = emptyConversation();
    try { localStorage.removeItem(this.key); } catch { /* nothing kept */ }
    this.#tell();
  }

  /** Calls fn on every change; returns the call that stops it. */
  subscribe = (fn: () => void) => { this.#listeners.add(fn); return () => { this.#listeners.delete(fn); }; };

  #tell() { this.#listeners.forEach(fn => fn()); }
}

/** The app's one conversation. */
export const conversation = new ConversationStore();
