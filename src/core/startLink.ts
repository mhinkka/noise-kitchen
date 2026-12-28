// What an address may ask of the app as it opens, after its "?": a song by its name, to present it in full screen, and to play it, as in
// "?song=Eisenherz&present&play". Works with a share link too, whose song stands after the "#".

/** What the address asks for. song: the name of an example song or one saved in this browser; without it, the song that is there. mine: the user's own of that name, where an example has it too. */
export interface StartLink { song?: string; mine?: true; present: boolean; play: boolean }

const KEYS = ['song', 'mine', 'present', 'play'] as const;

/** Whether a switch is on: named alone, or with anything that does not say no. */
const isOn = (v: string | null) => v !== null && !/^(0|no|off|false)$/i.test(v.trim());

/** Reads the part of an address from its "?" on. Null if it asks for nothing. */
export function readStartLink(search: string): StartLink | null {
  const q = new URLSearchParams(search), song = q.get('song')?.trim(), present = isOn(q.get('present')), play = isOn(q.get('play'));
  return song || present || play ? { ...(song ? { song, ...(isOn(q.get('mine')) ? { mine: true } : {}) } : {}), present, play } : null;
}

/** The same part without what was asked, leaving the rest as it is, so that a reload does not ask again. */
export function withoutStartLink(search: string): string {
  const rest = search.replace(/^\?/, '').split('&').filter(part => part && !KEYS.some(k => [...new URLSearchParams(part).keys()].includes(k)));
  return rest.length ? `?${rest.join('&')}` : '';
}
