// Keeps the song in this browser: saved a moment after each change, and read back at start-up. A rack
// saved before there were songs becomes the first track of a new one, and its old copy is left alone.
import { withInfo } from '../core/instrumentInfo';
import { bypassScripts } from '../core/scriptCode';
import { restoreSong, updateInstruments, type Song } from '../core/song';
import type { Patch } from '../core/types';
import { withBuiltinGm } from '../presets';

const KEY = 'modsynth.song.v1';
/** The single rack saved before there were songs. Only read, so an older version of the app still finds it. */
const OLD_RACK_KEY = 'modsynth.patch.v1';
/** Where that rack's name was kept, before names moved into the rack. */
const OLD_NAME_KEY = 'modsynth.name.v1';
/** How long after a change the song is saved, in ms, so a knob drag is saved once. */
const SETTLE_MS = 400;

/** What is stored under a key, parsed, or null if there is nothing readable. */
function read(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; }
}

/** A rack saved before names were kept in it, with the name saved beside it, or the starting rack's. */
export function withOldName(p: Patch): Patch {
  if (p.name !== undefined) return p;
  let name: string | null = null;
  try { name = localStorage.getItem(OLD_NAME_KEY); } catch { /* storage unavailable */ }
  return withInfo(p, { name: name || 'Basic voice' });
}

/** Saves and loads the song. */
export class SongStore {
  private song: Song | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private scriptsOff = false;
  private kept = true;
  private held = false;

  /** onKept is told when the browser stops storing the song, as when its storage is full, and when it does again. */
  constructor(private readonly onKept: (kept: boolean) => void = () => {}) {}

  /** The song as last changed, or null before the first change. */
  get current() { return this.song; }

  /** The saved song, or one made of the rack saved by an older version; null when neither can be read. */
  load(): Song | null {
    const saved = read(KEY), song = restoreSong(saved, null);
    if (song) return updateInstruments(song, withBuiltinGm);
    const old = restoreSong(null, read(OLD_RACK_KEY));
    return old && updateInstruments(old, withOldName);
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
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { kept = false; }
    if (kept === this.kept) return;
    this.kept = kept;
    this.onKept(kept);
  }

  /** What is to be stored for the song as it is now, by key, for a backup: there may be changes not saved yet. */
  stored(): Record<string, string> { return this.song ? { [KEY]: JSON.stringify(this.song) } : {}; }

  /** Stops saving the song, or goes on: a backup put in its place must not be overwritten as the page goes away. */
  hold(on: boolean) { this.held = on; }

  /** From now on saves the song with its scripts bypassed, starting at once (see audio/stallWatch.ts). */
  bypassScripts() {
    this.scriptsOff = true;
    this.flush();
  }
}
