// A word made up on the spot, for tags that nothing written before them can hold: a text cannot then end the tag it stands in, or pass for
// the user (guidance on the plan, planRules.ts, and what is attached, attachments.ts).

/** A word of twelve random characters, 0–9 and a–f. */
export const madeUpWord = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(16).padStart(2, '0')).join('');
