// What every tool of the assistant shares to check its input against the app: the error said back to Claude, and finding a track by id
// or name. A leaf file, so that the tool files import it without importing each other.
import { trackName, type Song, type Track } from '../song';

/** Thrown for an input that is wrong or names something that is not there; its message goes back to Claude, which can correct it. */
export class ToolInputError extends Error {}

/** A track by id or name (case ignored), or an error that lists the tracks. */
export function trackIn(s: Song, key: string): Track {
  const k = key.trim().toLowerCase();
  const t = s.tracks.find(x => x.id.toLowerCase() === k) ?? s.tracks.find(x => trackName(x).toLowerCase() === k);
  if (!t) throw new ToolInputError(`There is no track “${key}”. The tracks are: ${s.tracks.map(x => `${trackName(x)} (${x.id})`).join(', ')}.`);
  return t;
}
