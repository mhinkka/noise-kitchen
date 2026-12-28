// The keys that give the track on show another instrument: , and . for the previous and the next of its category, and with Shift for the previous and
// the next category. See decision 195.

/** What a key does. by: which way; across: from category to category. */
export interface InstrumentStep { by: 1 | -1; across: boolean }

const BY_KEY: Readonly<Record<string, 1 | -1>> = { ',': -1, '.': 1 };
/** The same keys by their place, as what they type with Shift differs: < on some keyboards and ; on others. */
const BY_PLACE: Readonly<Record<string, 1 | -1>> = { Comma: -1, Period: 1 };

/** The step a key press asks for, if any. A place that types a letter is another key there, as on a Dvorak keyboard. */
export function instrumentStep(e: Pick<KeyboardEvent, 'key' | 'code' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'>): InstrumentStep | undefined {
  if (e.ctrlKey || e.metaKey || e.altKey) return undefined;
  if (BY_KEY[e.key]) return { by: BY_KEY[e.key], across: false };
  const by = BY_PLACE[e.code], letter = e.key.toLowerCase() !== e.key.toUpperCase();
  return e.shiftKey && by && !letter ? { by, across: true } : undefined;
}
