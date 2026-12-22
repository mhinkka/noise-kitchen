// Whether the assistant can ask Claude on the user's own Claude plan: only where the app runs as an artifact on claude.ai, whose runtime offers
// the page `sample` with page tools (an Observer store). This is the only file that reads `window.claude`; elsewhere, as on GitHub Pages, it
// is not there and the plan is never used. The runtime asks the user's leave at the first question. See decision 55.
import { useSyncExternalStore } from 'react';

/** One turn as the runtime takes it. */
export interface SampleTurn { role: 'user' | 'assistant'; content: string }

/** A function of the page that Claude may call, as the runtime takes it. */
export interface SampleTool {
  name: string; description: string; inputSchema?: unknown;
  execute(input: Record<string, unknown>, context: { signal: AbortSignal }): unknown;
}

/** How a question is asked: the runtime's options that the assistant uses. */
export interface SampleOptions {
  onText?(update: { text: string; delta: string }): void;
  signal?: AbortSignal; tools?: SampleTool[];
  /** Pictures shown to Claude with the last turn: only where the plan's maxPictures says so. */
  images?: Blob[];
  modelTier?: 'default' | 'complex' | 'quick'; model?: string; effort?: 'low' | 'medium' | 'high';
}

/** Asks Claude on the user's plan: the runtime's `sample`, or a fake in tests. Rejects with { code, message, text?, reason? }. */
export type Sampler = (input: SampleTurn[], options: SampleOptions) => Promise<{ text: string; truncated: boolean }>;

/** Where the plan stands: still being looked for, usable with this sampler (maxPictures: how many a question may have, 0 for none), or not usable in this view. */
export type PlanState = { status: 'looking' } | { status: 'ready'; sample: Sampler; maxTools: number; maxPictures: number } | { status: 'none' };

/** What the page sees of the runtime. Read once, never assigned to. */
interface Runtime { use(name: string): Promise<unknown> }

/** The runtime's sample function, as it comes: callable, with its limits. */
type RuntimeSample = Sampler & { limits(): Promise<{ tools?: { maxCount: number }; images?: { maxCount: number } }> };

/** The plan in this view, with subscribers (Observer). */
export class ClaudePlan {
  #state: PlanState = { status: 'none' };
  readonly #listeners = new Set<() => void>();

  /** Where the plan stands now. */
  get state(): PlanState { return this.#state; }

  /** The sampler, while the plan is usable. */
  get sampler(): Sampler | null { return this.#state.status === 'ready' ? this.#state.sample : null; }

  /** Calls fn on every change; returns the call that stops it. */
  subscribe = (fn: () => void) => { this.#listeners.add(fn); return () => { this.#listeners.delete(fn); }; };

  /**
   * Looks for the runtime's sample, which needs no leave yet: only a question does. Without a runtime, as on GitHub Pages, the plan stays
   * unusable at once. A sample that cannot run the page's tools is no use to the assistant.
   */
  async start(runtime: Runtime | undefined = (globalThis as { claude?: Runtime }).claude) {
    if (!runtime || typeof runtime.use !== 'function') return;
    this.#set({ status: 'looking' });
    try {
      const sample = await runtime.use('sample') as RuntimeSample | null;
      const limits = sample && await sample.limits().catch(() => null);
      this.#set(sample && limits?.tools ? { status: 'ready', sample, maxTools: limits.tools.maxCount, maxPictures: limits.images?.maxCount ?? 0 } : { status: 'none' });
    } catch {
      this.#set({ status: 'none' });
    }
  }

  /** The plan cannot be used in this view any more: the user declined, or it is not allowed. Until the page is loaded again. */
  lost() { this.#set({ status: 'none' }); }

  #set(s: PlanState) { this.#state = s; this.#listeners.forEach(fn => fn()); }
}

/** The app's one plan. */
export const claudePlan = new ClaudePlan();

/** Where the plan stands, redrawn when that changes. */
export const useClaudePlan = () => useSyncExternalStore(claudePlan.subscribe, () => claudePlan.state);
