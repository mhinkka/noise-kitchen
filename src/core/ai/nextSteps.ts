// The next steps an answer offers: the assistant ends its answer with them in a <next> block, a line each, which is taken out of what is
// shown and made into buttons. They come within the answer, so they never cost a request of their own. See decision 72.

/** At most this many next steps are offered. */
export const MAX_NEXT = 3;

/** The longest next step taken, in characters: a longer one is no button. */
const MAX_LENGTH = 120;

const OPEN = '<next>', CLOSE = '</next>';

/** A text of an answer without its next steps, and those. */
export interface WithNext { text: string; next: string[] }

/** One line of the block as a request: without a list's mark or quotes around it. */
const tidy = (line: string) => line.trim().replace(/^([-*•]|\d+[.)])\s+/, '').replace(/^["“](.*)["”]$/, '$1').trim();

/** The next steps of a list as it came, tidied: each once, none too long, and few. */
export const tidyNext = (lines: readonly string[]): string[] =>
  [...new Set(lines.map(tidy).filter(l => l && l.length <= MAX_LENGTH))].slice(0, MAX_NEXT);

/**
 * Takes the <next> block out of a text. streaming: the text is still being written, so the start of a tag at its end is held back, and
 * no half of a block shows. A block that never ends was cut off, so its last line, which may be half a request, is left out.
 */
export function splitNext(text: string, streaming = false): WithNext {
  const lower = text.toLowerCase(), at = lower.lastIndexOf(OPEN);
  if (at < 0) {
    if (streaming) for (let n = OPEN.length - 1; n > 0; n--) if (lower.endsWith(OPEN.slice(0, n))) return { text: text.slice(0, -n), next: [] };
    return { text, next: [] };
  }
  const end = lower.indexOf(CLOSE, at), whole = end >= 0;
  const lines = text.slice(at + OPEN.length, whole ? end : undefined).split('\n');
  return {
    text: (text.slice(0, at) + (whole ? text.slice(end + CLOSE.length) : '')).trimEnd(),
    next: tidyNext(whole ? lines : lines.slice(0, -1)),
  };
}
