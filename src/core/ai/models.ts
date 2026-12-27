// The Claude models the assistant can use, with their prices and what each accepts in a request, and how hard it thinks (effort). With an API
// key the list comes from the account, so that new models show by themselves; the app knows the prices, which the API does not tell. See
// decision 8 of docs/ai-plan.md and decision 174.

/** A line of models: Claude Opus, Sonnet and so on. */
export type ModelLine = 'opus' | 'sonnet' | 'haiku' | 'fable' | 'mythos';

/** What a model accepts in a request: something else would have the whole request refused. */
export interface ModelAbilities {
  /** Whether it decides by itself how much to think, and whether the effort can be chosen. */
  adaptive: boolean; effort: boolean;
  /** Whether the API summarises the older part of a long conversation for it. */
  compaction: boolean;
  /** Which of the server's web search tools it takes. */
  webSearch: 'new' | 'basic' | null;
  /** Whether its remarks between tool calls come as thinking, empty unless asked for. */
  updates: boolean;
  /** Whether its thinking is tied to the conversation before it, and what no longer fits can be left out. */
  binding: boolean;
  /** Whether the server can ask another model when it declines. */
  fallback: boolean;
  /** The longest answer it can give, in tokens. */
  maxTokens: number;
}

/** What a model costs, in US dollars per million tokens. cached: for input read from the cache. */
export interface ModelPrice { input: number; output: number; cached: number }

/** A model the assistant offers. id: the API's; name: as the user sees it; price: null when the app does not know it. */
export interface ClaudeModel {
  id: string; name: string; line: ModelLine | null; price: ModelPrice | null; can: ModelAbilities;
  /** The day the model goes away, as the API writes it, '' when it is not told; absent while it stays. */
  retires?: string;
}

/** A model as the API lists it: the part of it that is used here. */
export interface ListedModel {
  id: string; display_name?: string; lifecycle?: string; retires_at?: string | null; max_tokens?: number | null;
  capabilities?: {
    thinking: { types: { adaptive: { supported: boolean } } }; effort: { supported: boolean };
    context_management: { compact_20260112: { supported: boolean } | null }; server_tools: { web_search: { supported: boolean } };
  } | null;
}

const price = (input: number, output: number, cached = input / 10): ModelPrice => ({ input, output, cached });

/** The prices known, by the model's id without its date. */
const PRICES: Readonly<Record<string, ModelPrice>> = {
  'claude-fable-5-2': price(8, 40, 0.2), 'claude-mythos-5-2': price(8, 40, 0.2),
  'claude-fable-5-1': price(10, 50, 0.25), 'claude-mythos-5-1': price(10, 50, 0.25), 'claude-fable-5': price(10, 50), 'claude-mythos-5': price(10, 50),
  'claude-opus-5-6': price(4, 20, 0.2), 'claude-opus-5-5': price(4, 20, 0.2), 'claude-opus-5': price(5, 25),
  'claude-opus-4-8': price(5, 25), 'claude-opus-4-7': price(5, 25), 'claude-opus-4-6': price(5, 25),
  'claude-sonnet-5-6': price(2, 10, 0.1), 'claude-sonnet-5-5': price(2, 10, 0.1), 'claude-sonnet-5': price(2, 10), 'claude-sonnet-4-6': price(3, 15),
  'claude-haiku-5-5': price(0.1, 0.5), 'claude-haiku-4-5': price(1, 5),
};

/** An id without the date some end in: claude-haiku-4-5-20251001 is claude-haiku-4-5. */
const undated = (id: string) => id.replace(/-\d{8}$/, '');

/** The line and version in an id: claude-opus-5-6 is opus, 5.6. A version not found counts as 0. */
function versionOf(id: string): { line: ModelLine | null; version: number } {
  const m = /^claude-(opus|sonnet|haiku|fable|mythos)-(\d+)(?:-(\d))?$/.exec(undated(id));
  return m ? { line: m[1] as ModelLine, version: +m[2] + +(m[3] ?? 0) / 10 } : { line: null, version: 0 };
}

/**
 * A model of the API's list as the app uses it. What the API does not tell of a model, or tells of none, goes by its line and version: a
 * model newer than those known is taken to accept what the newest known does.
 */
export function modelFrom(m: ListedModel): ClaudeModel {
  const { line, version } = versionOf(m.id), c = m.capabilities, top = line === 'fable' || line === 'mythos', recent = version >= 4.6;
  return {
    id: m.id, name: m.display_name || m.id, line, price: PRICES[undated(m.id)] ?? null,
    can: {
      adaptive: c ? c.thinking.types.adaptive.supported : recent, effort: c ? c.effort.supported : recent,
      compaction: c ? !!c.context_management.compact_20260112?.supported : recent,
      webSearch: c && !c.server_tools.web_search.supported ? null : recent ? 'new' : 'basic',
      updates: top ? version >= 5 : line !== 'haiku' && version >= 5.5,
      binding: version >= (top ? 5.1 : 5.5),
      fallback: top || line === 'opus' ? version >= 5 : line === 'sonnet' && version >= 5.5,
      maxTokens: m.max_tokens ?? (recent ? 128_000 : 64_000),
    },
    ...(m.lifecycle === 'deprecated' ? { retires: m.retires_at ?? '' } : {}),
  };
}

/** The newest models, the default first: those offered where the account's own list is not known, as on a Claude plan. */
export const CLAUDE_MODELS: readonly ClaudeModel[] = [
  modelFrom({ id: 'claude-opus-5-6', display_name: 'Claude Opus 5.6' }),
  modelFrom({ id: 'claude-sonnet-5-6', display_name: 'Claude Sonnet 5.6' }),
  modelFrom({ id: 'claude-haiku-5-5', display_name: 'Claude Haiku 5.5' }),
];

/** The model used until the user chooses another. */
export const DEFAULT_MODEL = CLAUDE_MODELS[0].id;

/** What the models of each line are good for. */
const ABOUT: Record<ModelLine, string> = {
  opus: 'Very able: best for larger changes to songs and instruments.',
  sonnet: 'Costs less than Opus, and is quicker. Good for most requests.',
  haiku: 'The cheapest and fastest line: for questions more than changes.',
  fable: 'The most able line, and the dearest: for the hardest requests. It may take long.',
  mythos: 'The most able line, and the dearest: for the hardest requests. It may take long.',
};

/** What a model is good for, in a sentence or two; '' for one of a line the app does not know. */
export const aboutModel = (m: ClaudeModel) => (m.line ? ABOUT[m.line] : '');

/** Whether Anthropic has to keep what is sent to the model for 30 days, as it asks for its most able models. */
export function keepsData(m: ClaudeModel): boolean {
  const { line, version } = versionOf(m.id);
  return line === 'fable' || line === 'mythos' || (line === 'opus' && version >= 5.6);
}

/** How hard Claude thinks before it answers. */
export type Effort = 'low' | 'medium' | 'high';

/** The efforts offered, with what each trades. */
export const EFFORTS: readonly { id: Effort; label: string; about: string }[] = [
  { id: 'low', label: 'Low', about: 'Answers soonest and costs least; may do larger changes less well.' },
  { id: 'medium', label: 'Medium', about: 'Enough for most requests.' },
  { id: 'high', label: 'High', about: 'Thinks longer and costs more: for larger changes.' },
];

/** The effort used until the user chooses another. */
export const DEFAULT_EFFORT: Effort = 'medium';

/** The model id read back from the settings, or the default one for anything that is none. Whether the account has it is seen later. */
export const modelIdOf = (id: unknown): string => (typeof id === 'string' && /^claude-[\w.-]{1,80}$/.test(id) ? id : DEFAULT_MODEL);

/** The effort given, or the default one for anything else. */
export const effortOf = (x: unknown): Effort => (EFFORTS.some(e => e.id === x) ? x as Effort : DEFAULT_EFFORT);

/** The models to choose from: all that the account lists, or the newest known when that is not known (null). */
export const offeredModels = (available: readonly ClaudeModel[] | null): readonly ClaudeModel[] => (available?.length ? available : CLAUDE_MODELS);

/** The models in two groups: the newest of each line, and the older ones, each in the order of the list, which is newest first. */
export function modelGroups(offered: readonly ClaudeModel[]): { newest: ClaudeModel[]; older: ClaudeModel[] } {
  const isNewest = (m: ClaudeModel) => m.line !== null && offered.find(o => o.line === m.line) === m;
  return { newest: offered.filter(isNewest), older: offered.filter(m => !isNewest(m)) };
}

/**
 * The model to use: the one chosen when it is offered, else the newest offered of its line, else of the lines from Opus down. Never one of a
 * dearer line that the user did not choose, unless nothing else is offered.
 */
export function usableModel(chosen: string, offered: readonly ClaudeModel[]): ClaudeModel {
  const newest = (line: ModelLine | null) => (line ? offered.find(m => m.line === line) : undefined);
  return offered.find(m => undated(m.id) === undated(chosen)) ?? newest(versionOf(chosen).line)
    ?? newest('opus') ?? newest('sonnet') ?? newest('haiku') ?? offered[0] ?? CLAUDE_MODELS[0];
}
