// Which questions of a conversation can still be changed and asked again, and the conversation as it was before one of them. The panel's
// entries and the messages sent are two lists: they are matched from their ends, as the oldest messages may have been left out. See decision 81.
import type { BetaMessageParam } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import type { Conversation, ShownEntry } from './conversation';

/** How the state of the app begins, which stands first in the message of every question, and in no other. */
export const STATE_START = '<app_state>';
/** What stands between a question and the guidance sent along with it. */
export const ADDED = '\n\nThe user adds, meanwhile:\n';

/** Whether a message asks a question, rather than give the results of tools or guidance. */
const asks = (m: BetaMessageParam) => {
  const first = m.role === 'user' && Array.isArray(m.content) ? m.content[0] : undefined;
  return first?.type === 'text' && first.text.startsWith(STATE_START);
};

/** The words of a question as the panel shows them, with any guidance that went along. */
export const questionText = (e: ShownEntry) => e.parts.flatMap(p => (p.kind === 'file' ? [] : [p.text])).join('\n\n');
/** The names of the files that went with a question. */
export const questionFiles = (e: ShownEntry) => e.parts.flatMap(p => (p.kind === 'file' ? [p.text] : []));

/**
 * The conversation before a question, or null if it cannot be asked again: its message is no longer kept, or it was not written by the user,
 * as a pass over a MIDI file is not. What the conversation has cost stays, as it was spent.
 */
export function beforeQuestion(c: Conversation, entry: ShownEntry): Conversation | null {
  const at = c.shown.indexOf(entry);
  if (at < 0 || entry.role !== 'user') return null;
  const later = c.shown.slice(at + 1).filter(e => e.role === 'user').length;
  const questions = c.api.flatMap((m, i) => (asks(m) ? [i] : [])), i = questions[questions.length - 1 - later];
  if (i === undefined) return null;
  const { content } = c.api[i], last = typeof content === 'string' ? undefined : content?.[content.length - 1], words = entry.parts[0]?.text;
  if (last?.type !== 'text' || !words || (last.text !== words && !last.text.startsWith(words + ADDED))) return null;
  // How large it was then is not known: the next answer tells
  return { ...c, api: c.api.slice(0, i), shown: c.shown.slice(0, at), context: 0 };
}
