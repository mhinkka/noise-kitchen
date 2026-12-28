// The button beside Save in Song and Instrument properties that saves an example in place of the user's own of the same name. Save itself does not,
// as the two are different things (see core/origin.ts and decision 186), so it has to be asked for.

/** What the button and its explanation are about. noun: "song" or "instrument"; name: the one both have. */
interface Namesake { noun: string; name: string }

/** Why Save waits, and what can be done, for an example where the user has saved something under its name. */
export const namesakeText = (kind: string, noun: string) =>
  `This is ${kind}, and you have saved ${noun === 'instrument' ? 'an' : 'a'} ${noun} of your own under the same name. Give this one another name to keep both, or press Replace yours to save it in place of your own.`;

/** What a message that Save waits for another name adds, where the user has saved something under this one. */
export const orReplace = (store: { find(name: string): unknown }, name: string) => (store.find(name) ? ', or press Replace yours to save it over your own of that name' : '');

/** The button. onReplace saves over the user's own. */
export function ReplaceMine({ noun, name, onReplace }: Namesake & { onReplace(): void }) {
  return <button type="button" onClick={onReplace} title={`Saves this ${noun} in place of your own “${name}”, which is then gone from this browser`}>Replace yours</button>;
}
