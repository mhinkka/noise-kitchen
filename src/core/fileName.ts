// Names for the files a song or an instrument is saved to.

/** A name in letters, digits and hyphens, as "Neon harbour!" becomes neon-harbour; the fallback if nothing is left. Letters of all alphabets stay. */
export const plainName = (name: string, fallback: string) =>
  name.normalize('NFC').replace(/[^\p{L}\p{M}\p{N}_\- ]+/gu, '').trim().replace(/\s+/g, '-').toLowerCase() || fallback;

/** The date and time in a file's name, such as 2026-12-17-153000. */
export function timestamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** The name of an exported audio file, such as neon-harbour-2026-12-17-153000.nk.mp3. name: of what is in it; ending: the format's extension. */
export const exportName = (name: string, fallback: string, ending: string, made: Date) => `${plainName(name, fallback)}-${timestamp(made)}.nk.${ending}`;
