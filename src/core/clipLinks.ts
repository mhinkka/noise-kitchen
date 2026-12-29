// Linked clips: clips of notes that play the same, so that a change of one changes them all. Each keeps its own place and length, on any
// track; what they share is their contents: the notes, the lanes, the repeat, the chords they follow, and their takes. Every linked clip holds these
// itself, so whatever plays, shows or saves a clip needs to know nothing of links. keepLinks brings the others in line after a change of the
// song, whoever made it. See decision 111.
import { freshTakes } from './noteTakes';
import { uid } from './patch';
import { allClips, mapClips } from './slots';
import type { Clip, Song } from './song';
import type { PlacedClip } from './timeline';

/** What linked clips have in common. */
type Contents = Pick<Clip, 'notes' | 'lanes' | 'loop' | 'follow' | 'takes'>;
const SHARED = ['notes', 'lanes', 'loop', 'follow', 'takes'] as const satisfies readonly (keyof Contents)[];

/** Whether two clips hold the very same contents, or equal ones. */
const identical = (a: Clip, b: Clip) => SHARED.every(k => a[k] === b[k]);
/** Whether two clips hold what linked clips have in common alike. */
export const sameContents = (a: Clip, b: Clip) => SHARED.every(k => a[k] === b[k] || JSON.stringify(a[k]) === JSON.stringify(b[k]));

/** A clip with the contents of another. */
function withContents({ notes: _notes, lanes: _lanes, loop: _loop, follow: _follow, takes: _takes, ...own }: Clip, from: Clip): Clip {
  return { ...own, notes: from.notes, ...(from.lanes ? { lanes: from.lanes } : {}), ...(from.loop ? { loop: from.loop } : {}), ...(from.follow ? { follow: from.follow } : {}), ...(from.takes ? { takes: from.takes } : {}) };
}

/** A clip linked to no other. */
export const unlinked = (c: Clip): Clip => { if (!c.link) return c; const { link: _link, ...rest } = c; return rest; };

/** The song's clips by their link. */
function linkGroups(s: Song): Map<string, Clip[]> {
  const groups = new Map<string, Clip[]>();
  for (const t of s.tracks) for (const c of allClips(t)) if (c.link) groups.set(c.link, [...(groups.get(c.link) ?? []), c]);
  return groups;
}

/** The song with some clips replaced by others. */
const replaced = (s: Song, by: ReadonlyMap<Clip, Clip>): Song =>
  (by.size ? { ...s, tracks: s.tracks.map(t => mapClips(t, c => by.get(c) ?? c)) } : s);

/**
 * The song after a change, with linked clips alike again: they take on what the change did to one of them, or to the first of several. A
 * clip new to a link takes on what the others hold, and one left alone is linked no more.
 */
export function keepLinks(before: Song, after: Song): Song {
  if (before.tracks === after.tracks) return after;
  const groups = linkGroups(after);
  if (!groups.size) return after;
  const was = new Map(before.tracks.flatMap(t => allClips(t).map(c => [c.id, c] as const))), by = new Map<Clip, Clip>();
  for (const clips of groups.values()) {
    if (clips.length < 2) { by.set(clips[0], unlinked(clips[0])); continue; }
    const known = clips.filter(c => was.has(c.id)), leader = known.find(c => !sameContents(c, was.get(c.id)!)) ?? known[0] ?? clips[0];
    for (const c of clips) if (!identical(c, leader)) by.set(c, withContents(c, leader));
  }
  return replaced(after, by);
}

/** A song read back, without links that do not hold: of a clip alone, or of one that plays something else than the first of them. */
export function tidyLinks(s: Song): Song {
  const by = new Map<Clip, Clip>();
  for (const [first, ...others] of linkGroups(s).values()) {
    const alike = others.filter(c => sameContents(c, first));
    if (!alike.length) by.set(first, unlinked(first));
    for (const c of others) by.set(c, alike.includes(c) ? withContents(c, first) : unlinked(c));
  }
  return replaced(s, by);
}

/** For copies made together: gives each a new link in place of its own, the same for those linked to each other. So they are not linked to what they were copied from, nor taken for parts of the same takes. */
export function freshLinks(): (c: Clip) => Clip {
  const links = new Map<string, string>(), takes = freshTakes();
  return was => {
    const c = takes(was);
    if (!c.link) return c;
    if (!links.has(c.link)) links.set(c.link, uid('link'));
    return { ...c, link: links.get(c.link)! };
  };
}

/** For linked clips that were each changed in their own way: gives those that were linked and still hold the same a new link, and so parts them from the others. */
export function alikeLinks(): (c: Clip) => Clip {
  const seen: { was: string; clip: Clip; link: string }[] = [];
  return c => {
    if (!c.link) return c;
    let one = seen.find(x => x.was === c.link && sameContents(x.clip, c));
    if (!one) seen.push(one = { was: c.link, clip: c, link: uid('link') });
    return { ...c, link: one.link };
  };
}

/** The song with changed clips in place of the old, where those left as they were are linked to them no more. by: the new clip of each old one. */
export function changedApart(s: Song, by: ReadonlyMap<Clip, Clip>): Song {
  const left = new Set(s.tracks.flatMap(t => allClips(t).flatMap(c => (c.link && !by.has(c) ? [c.link] : [])))), fresh = freshLinks();
  return replaced(s, new Map([...by].map(([was, now]) => [was, was.link && left.has(was.link) ? fresh(now) : now])));
}

/** The clips linked to a clip, besides itself. */
export const linkedTo = (s: Song, c: Clip): Clip[] => (c.link ? s.tracks.flatMap(t => allClips(t).filter(x => x.link === c.link && x.id !== c.id)) : []);

/** The song with these clips linked to no other: from now on each changes by itself. */
export function unlinkClips(s: Song, ids: readonly string[]): Song {
  const out = replaced(s, new Map(s.tracks.flatMap(t => allClips(t).flatMap(c => (c.link && ids.includes(c.id) ? [[c, unlinked(c)] as const] : [])))));
  return keepLinks(s, out);
}

/** The ids of these clips and of all that are linked to them. */
export function withLinked(s: Song, ids: readonly string[]): string[] {
  const clips = s.tracks.flatMap(allClips), links = new Set(clips.flatMap(c => (c.link && ids.includes(c.id) ? [c.link] : [])));
  return clips.filter(c => ids.includes(c.id) || (c.link && links.has(c.link))).map(c => c.id);
}

/** A copy to be put in place, and the clip it is linked to, which gets the same link then. */
export interface LinkedCopy extends PlacedClip { origin?: string }

/** Copies as links of the clips they were made from. ids: those clips, in the same order; one that is no longer in the song, or a recording, leaves its copy a plain one. */
export function asLinks(s: Song, copies: readonly PlacedClip[], ids: readonly string[]): LinkedCopy[] {
  const clips = s.tracks.flatMap(allClips), links = new Map<string, string>();
  return copies.map((p, i) => {
    const from = clips.find(c => c.id === ids[i]);
    if (!from || from.kind !== 'notes') return p;
    const link = links.get(from.id) ?? from.link ?? uid('link');
    links.set(from.id, link);
    return { ...p, clip: { ...withContents(p.clip, from), link }, origin: from.id };
  });
}

/** The song with the clip that a copy is linked to holding its link too. */
export function linkOrigin(s: Song, { origin, clip }: LinkedCopy): Song {
  const from = origin && s.tracks.flatMap(allClips).find(c => c.id === origin);
  return from && from.link !== clip.link ? replaced(s, new Map([[from, { ...from, link: clip.link! }]])) : s;
}
