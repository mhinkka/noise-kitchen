// The Claude models the assistant can use, with their prices, and how hard it thinks (effort). See decision 8 of docs/ai-plan.md.

/** A model the assistant offers. id: the API's; name: as the user sees it; input and output: US dollars per million tokens. */
export interface ClaudeModel { id: string; name: string; about: string; input: number; output: number }

/** The models offered, the default first. */
export const CLAUDE_MODELS: readonly ClaudeModel[] = [
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', about: 'The most able: best for larger changes to songs and instruments.', input: 4, output: 20 },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', about: 'Costs about half as much, and is quicker. Good for most requests.', input: 2, output: 10 },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', about: 'Much cheaper and faster: for questions more than changes.', input: 0.1, output: 0.5 },
];

/** The model used until the user chooses another. */
export const DEFAULT_MODEL = CLAUDE_MODELS[0].id;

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

/** The model with this id, or the default one for an id no longer offered (as one read back from an older version). */
export const modelOf = (id: unknown): ClaudeModel => CLAUDE_MODELS.find(m => m.id === id) ?? CLAUDE_MODELS[0];

/** The effort given, or the default one for anything else. */
export const effortOf = (x: unknown): Effort => (EFFORTS.some(e => e.id === x) ? x as Effort : DEFAULT_EFFORT);

/**
 * The models of the list that the key may use. available: the ids the account lists, or null when that is not known, which offers them all.
 * An account that lists none of them is offered them all too, rather than nothing.
 */
export function offeredModels(available: readonly string[] | null): ClaudeModel[] {
  const kept = available ? CLAUDE_MODELS.filter(m => available.includes(m.id)) : [];
  return kept.length ? kept : [...CLAUDE_MODELS];
}

/** The model to use: the one chosen when the key may use it, else the first offered. */
export const usableModel = (chosen: string, offered: readonly ClaudeModel[]): ClaudeModel =>
  offered.find(m => m.id === chosen) ?? offered[0] ?? CLAUDE_MODELS[0];
