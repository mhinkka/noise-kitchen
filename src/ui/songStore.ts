// Keeps the song in this browser: saved a moment after each change, and read back at start-up, by each tab its own. A rack
// saved before there were songs becomes the first track of a new one, and its old copy is left alone.
import { MAX_INSTRUMENT_NAME, tidyText } from '../core/instrumentInfo';
import { bypassScripts } from '../core/scriptCode';
import { restoreSong, updateInstruments, type Song } from '../core/song';
import type { Patch } from '../core/types';
import { reopened } from './songLibrary';

const KEY = 'modsynth.song.v1';
/** The single rack saved before there were songs. Only read, so an older version of the app still finds it. */
const OLD_RACK_KEY = 'modsynth.patch.v1';
/** Where that rack's name was kept, before names moved into the rack. */
const OLD_NAME_KEY = 'modsynth.name.v1';
/** What this tab had is in sessionStorage under the same key: a reload brings that back, and not what another tab saved since. */
function keepHere(text: string | null) {
  try { if (text === null) sessionStorage.removeItem(KEY); else sessionStorage.setItem(KEY, text); } catch {
    try { sessionStorage.removeItem(KEY); } catch { /* no such storage */ } // no room: an old one is worse than none
  }
}
/** How long after a change the song is saved, in ms, so a knob drag is saved once. */
const SETTLE_MS = 400;

/** What is stored under a key, parsed, or null if there is nothing readable. */
function read(key: string, from = () => localStorage): unknown {
  try { return JSON.parse(from().getItem(key) ?? 'null'); } catch { return null; }
}

/** A rack saved before names were kept in it, with the name saved beside it, or the starting rack's. */
export function withOldName(p: Patch): Patch {
  if (p.name !== undefined) return p;
  let name: string | null = null;
  try { name = localStorage.getItem(OLD_NAME_KEY); } catch { /* storage unavailable */ }
  return { ...p, name: tidyText(name || 'Basic voice', MAX_INSTRUMENT_NAME) };
}

/** Saves and loads the song. */
export class SongStore {
  private song: Song | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private scriptsOff = false;
  private kept = true;
  private held = false;
  private mine = false;

  /** onKept is told when the browser stops storing the song, as when its storage is full, and when it does again. */
  constructor(private readonly onKept: (kept: boolean) => void = () => {}) {}

  /** The song as last changed, or null before the first change. */
  get current() { return this.song; }

  /** Whether the song loaded was this tab's own from before a reload, and not the one saved last by any tab. */
  get own() { return this.mine; }

  /** This tab's song, or the last one saved, or one made of the rack saved by an older version; null when neither can be read. */
  load(): Song | null {
    const here = restoreSong(read(KEY, () => sessionStorage), null), song = here ?? restoreSong(read(KEY), null);
    this.mine = !!here;
    if (song) return reopened(song);
    const old = restoreSong(null, read(OLD_RACK_KEY));
    return old && reopened(updateInstruments(old, withOldName));
  }

  /** Notes a change, and saves it a moment later. */
  changed(s: Song) {
    this.song = s;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), SETTLE_MS);
  }

  /** Saves what has changed now, such as when the page is going away. */
  flush() {
    clearTimeout(this.timer);
    if (!this.song || this.held) return;
    const s = this.scriptsOff ? updateInstruments(this.song, bypassScripts) : this.song;
    let kept = true;
    const text = JSON.stringify(s);
    try { localStorage.setItem(KEY, text); } catch { kept = false; }
    // One with its scripts bypassed is for the next page, whichever tab opens it: this one's undo history has them on
    keepHere(this.scriptsOff ? null : text);
    if (kept === this.kept) return;
    this.kept = kept;
    this.onKept(kept);
  }

  /** What is to be stored for the song as it is now, by key, for a backup: there may be changes not saved yet. */
  stored(): Record<string, string> { return this.song ? { [KEY]: JSON.stringify(this.song) } : {}; }

  /** Stops saving the song, or goes on: a backup put in its place must not be overwritten as the page goes away. */
  hold(on: boolean) { this.held = on; if (on) keepHere(null); }

  /** From now on saves the song with its scripts bypassed, starting at once (see audio/stallWatch.ts). */
  bypassScripts() {
    this.scriptsOff = true;
    this.flush();
  }
}
