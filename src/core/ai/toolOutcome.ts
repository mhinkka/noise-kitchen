// What the assistant's tools give back and may ask, whichever part of the app runs them.
import type { Change } from './operations';

/**
 * What a tool did: its result for Claude, whether that is an error Claude should correct, the words of its chip in the panel (none if
 * empty), and the changes it made to the song, for the answer's Changes list.
 */
export interface ToolOutcome { text: string; error: boolean; chip?: string; changes?: Change[] }

/**
 * Asks the user's yes for something that cannot be undone, with a card in the answer, and resolves to their answer: false after Stop, or
 * if they decline. A yes holds for that one thing only (decision 4 of docs/ai-plan.md).
 */
export type Approve = (question: string) => Promise<boolean>;
