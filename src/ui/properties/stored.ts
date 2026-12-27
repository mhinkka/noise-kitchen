// Finds the instrument, song or module that a tooltip names (tipOpens.ts): of the song worked on it says which track, and of all else it gives a copy.
import { asChosen, type FoundModules } from '../../core/instrumentInfo';
import { parseKey, type ShortlistKey } from '../../core/moduleFavourites';
import { makeModule } from '../../core/patch';
import type { Song } from '../../core/song';
import type { ModuleState, Patch } from '../../core/types';
import { isKnownType } from '../../modules';
import { presetNamed } from '../../presets';
import { EXAMPLE_SONGS } from '../../songs';
import { instrumentStore } from '../library';
import { sameName } from '../savedStore';
import { savedSongs } from '../songLibrary';
import { readInstalled } from '../subLibraries';
import { readSubs } from '../subLibrary';
import type { SongRef, TipOpens } from './tipOpens';

/** What a tooltip opens: the song worked on, a track of it, or a copy of something that is not in it. */
export type Opened = { kind: 'now' } | { kind: 'track'; id: string } | Stored;
/** An instrument or song that is not the one worked on, or modules. */
export type Stored = { kind: 'instrument'; patch: Patch } | { kind: 'song'; song: Song; of: SongRef } | { kind: 'modules'; found: FoundModules };

/** A song by its name, among the examples or those saved. */
function songOf(r: Exclude<SongRef, { song: 'now' }>): Song | undefined {
  if (r.song === 'example') return EXAMPLE_SONGS.find(s => s.name === r.name)?.make();
  const s = savedSongs.read().find(x => sameName(x.name, r.name));
  return s && { ...s.value, name: s.name };
}

/** A module that can be added, as a new one. */
function moduleOf(key: ShortlistKey): ModuleState | undefined {
  const t = parseKey(key);
  if (t?.kind === 'type') return isKnownType(t.type) ? makeModule(t.type) : undefined;
  return (t?.kind === 'sub' ? readSubs() : readInstalled().find(l => l.name === t?.library)?.subs)?.find(s => s.name === t?.name)?.module;
}

/** What a tooltip names; undefined if it is gone. now: the song worked on; shownId: the track whose instrument is on show. */
export function openedBy(r: TipOpens, now: Song, shownId: string): Opened | undefined {
  if ('module' in r) {
    const m = moduleOf(r.module);
    return m && { kind: 'modules', found: { modules: [m] } };
  }
  if ('song' in r) {
    if (r.song === 'now') return { kind: 'now' };
    const song = songOf(r);
    return song && { kind: 'song', song, of: r };
  }
  if (r.instrument === 'track') {
    const id = r.id ?? shownId;
    return now.tracks.some(t => t.id === id) ? { kind: 'track', id } : undefined;
  }
  if (r.instrument === 'in') {
    const own = r.of.song === 'now', t = (r.of.song === 'now' ? now : songOf(r.of))?.tracks[r.at];
    return t && (own ? { kind: 'track', id: t.id } : { kind: 'instrument', patch: t.instrument });
  }
  if (r.instrument === 'preset') {
    const p = presetNamed(r.name);
    return p && { kind: 'instrument', patch: asChosen(p.patch, p.name, p) };
  }
  const s = instrumentStore.read().find(x => sameName(x.name, r.name));
  return s && { kind: 'instrument', patch: asChosen(s.value, s.name) };
}
