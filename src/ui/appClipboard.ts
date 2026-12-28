// The app's one clipboard. What is copied goes on the clipboard of the system as text (core/pasted.ts), so that it can be pasted in another tab or browser,
// and is kept in this browser too, for when that cannot be read, and with whole recordings.
// A view that gets Ctrl+V says here what it would do with a paste (`ask`); the browser then sends its paste event, which needs no permission. A menu has to ask for the clipboard (`fetch`). See decisions 154 to 156.
import { MAX_READ, NOTHING, readPastedText, samplesOfThing, sanitizeThing, textOfCopy, throughSong, type Pasted, type Thing, type ThingOf } from '../core/pasted';
import { uid } from '../core/patch';
import type { Song } from '../core/song';
import { importSamples, isBuiltin, storedSample, type EmbeddedSamples } from '../audio/samples';
import { isAudioFile } from './tracks/audioTakes';
import { partsNow, samplesNow } from './fileSamples';

/** Pastes something. shift: Shift was held, for links or cables. Returns whether it was something it can take. */
export type Paster = (thing: Thing, shift: boolean) => boolean;
/** Pastes things of one kind. It may still refuse one by returning false. */
type Taker<K extends Thing['kind']> = (thing: ThingOf<K>, shift: boolean) => unknown;
/** A paster that takes one kind of thing only. */
export const only = <K extends Thing['kind']>(kind: K, run: Taker<K>): Paster =>
  (thing, shift) => thing.kind === kind && run(thing as ThingOf<K>, shift) !== false;
/** The app that is pasted into. ctx: decodes samples; say: tells the user something; openFile: opens a file that is no sound; opening: something is about to be pasted. */
export interface PasteHost { ctx: BaseAudioContext; say(text: string): void; openFile(f: File): void; opening(): void }
/** What was copied last in this browser. sent: it is on the clipboard of the system too, unless something else was put there since. */
interface Kept { id: string; sent: boolean; thing: Thing }

const KEY = 'modsynth.copied.v1';
/** Where older versions kept what was copied. */
const OLD_KEYS = ['modsynth.clip.v1', 'modsynth.trackclip.v1'];
/** The longest text put on the system's clipboard; what is longer goes without its samples. Browsers were tried with this much. */
const MAX_TEXT = 30e6;
/** The longest copy kept in the storage of this browser, which the song at hand needs as well. A longer one is kept until the page is closed. */
const MAX_KEPT = 1e6;
/** How long the paste event may take to come after the key, in milliseconds. */
const PATIENCE = 300;
/** The first thing seen in a new browser, over which one may paste too. */
const WELCOME = '.welcome';
/** Where Ctrl+V is not for the app: fields, and dialogs and menus. */
const FIELDS = 'input,textarea,select,[contenteditable]:not([contenteditable=false]),[role=dialog]:not(.welcome),[role=menu],.modmenu,.pm-over,.ai-panel';

/** A field out of sight, with the focus, for as long as the browser needs one. The function it gives puts the focus back. */
function unseenField(): () => void {
  const field = document.createElement('textarea'), had = document.activeElement;
  field.value = ' ';
  field.tabIndex = -1;
  field.setAttribute('aria-hidden', 'true');
  field.inputMode = 'none'; // no keyboard on the screen
  field.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';
  document.body.append(field);
  field.focus({ preventScroll: true });
  field.select();
  return () => {
    const mine = document.activeElement === field;
    field.remove();
    if (mine && had instanceof HTMLElement) had.focus({ preventScroll: true });
  };
}

/** Puts a text on the system's clipboard, at once and without asking, which browsers allow right after a click or a key. */
function send(text: string): boolean {
  if (typeof document === 'undefined') return false;
  let done = false;
  const back = unseenField(), put = (e: ClipboardEvent) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    e.clipboardData?.setData('text/plain', text);
    done = !!e.clipboardData;
  };
  document.addEventListener('copy', put, true);
  try { done = document.execCommand('copy') && done; } catch { done = false; }
  document.removeEventListener('copy', put, true);
  back();
  return done;
}

/** Whether the browser may let a menu read the system's clipboard. */
const canRead = () => typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function';

class AppClipboard {
  /** What was copied last here, for when the storage has no room for it. */
  #own: Kept | null = null;
  /** The text in the storage last read, and what it held, as it is asked for at every drawing. */
  #read: { raw: string; kept: Kept | null } | null = null;
  #asked: { run: Paster; shift: boolean; end(): void } | null = null;
  #pasters = new Map<Thing['kind'], Paster>();
  /** How many times a menu asked for the clipboard. */
  #fetched = 0;
  #sound: ((f: File) => void) | null = null;
  #app: PasteHost | null = null;

  /** Copies something. song: the one that a track or clips are from, or that is copied. Returns what the user is to know beyond that it was copied, or nothing. */
  write(thing: Thing, song?: Song): string {
    const id = uid('copy');
    // For other browsers recordings are cut to what is played; here they are whole
    const { thing: out, samples } = this.#packed(thing, song), size = Object.values(samples).reduce((n, s) => n + s.data.length, 0), whole = size < MAX_TEXT;
    const sent = send(textOfCopy(whole ? out : thing, id, whole && size ? samples : undefined));
    this.#own = { id, sent, thing };
    try {
      for (const k of OLD_KEYS) localStorage.removeItem(k);
      const text = JSON.stringify(this.#own);
      if (text.length > MAX_KEPT) localStorage.removeItem(KEY); else localStorage.setItem(KEY, text);
    } catch {
      // Too big: what was there before must not come back in its place
      try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
    }
    return !sent ? ' It can be pasted in this browser only, as the browser gave no access to the clipboard.' : !whole ? ' Its samples are too large for the clipboard, so another browser gets it without them: use a file there.' : '';
  }

  /** Tells the user something about what is copied or pasted. */
  say(text: string) { this.#app?.say(text); }

  /** What was copied last in this browser, or null. */
  read(): Thing | null { return this.#kept()?.thing ?? null; }

  #kept(): Kept | null {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        if (this.#read?.raw !== raw) this.#read = { raw, kept: this.#check(raw) };
        return this.#read.kept ?? this.#own;
      }
    } catch { /* storage unavailable */ }
    return this.#own;
  }
  #check(raw: string): Kept | null {
    try {
      const x = JSON.parse(raw) as Partial<Kept>, thing = sanitizeThing(x.thing);
      return thing && { id: String(x.id), sent: x.sent === true, thing };
    } catch { return null; }
  }

  #packed(thing: Thing, song?: Song): { thing: Thing; samples: EmbeddedSamples } {
    let samples: EmbeddedSamples = {}, out = thing;
    if (thing.kind !== 'modules' && thing.kind !== 'instrument' && song) out = throughSong(thing, song, s => { const cut = partsNow(s); samples = cut.samples; return cut.song; });
    return { thing: out, samples: { ...samplesNow(samplesOfThing(out).filter(id => !isBuiltin(id) && !samples[id])), ...samples } };
  }

  /** Says what to do with things of a kind where the view that has the keyboard cannot take them. Returns what ends it. */
  takes<K extends Thing['kind']>(kind: K, run: Taker<K>): () => void {
    const paster = only(kind, run);
    this.#pasters.set(kind, paster);
    return () => { if (this.#pasters.get(kind) === paster) this.#pasters.delete(kind); };
  }

  /** Says what to do with a sound file copied in the file manager. Returns what ends it. */
  takesSound(run: (f: File) => void): () => void {
    this.#sound = run;
    return () => { if (this.#sound === run) this.#sound = null; };
  }

  /** Called at the press of Ctrl+V, whose own action must then not be prevented (see holdKey): run gets what is pasted. */
  ask(run: Paster, shift: boolean) {
    this.#asked?.end();
    const back = unseenField(), end = () => { clearTimeout(timer); back(); this.#asked = null; };
    // No event: the browser keeps its clipboard to itself, so what was copied here is pasted
    const timer = setTimeout(() => { end(); this.#give(this.read(), run, shift); }, PATIENCE);
    this.#asked = { run, shift, end };
  }
  /** Whether a menu may have something to paste: it cannot know what the system's clipboard holds before asking for it. */
  get mayPaste() { return canRead() || this.read() !== null; }

  /** Pastes from a menu, which has to ask the browser for the clipboard; the browser may ask the user first. run may be called much later, so it must go by how things are then. */
  async fetch(run: Paster, shift = false) {
    const mine = ++this.#fetched, kept = this.#kept();
    if (kept && !kept.sent) { this.#give(kept.thing, run, shift); return; }
    let text: string | null = null;
    try { if (canRead()) text = await navigator.clipboard.readText(); } catch { /* the browser or the user said no */ }
    // Asked again while the browser waited for an answer: the last one counts
    if (mine !== this.#fetched) return;
    if (text !== null) { await this.#paste(text, run, shift); return; }
    const own = this.read();
    if (own) this.#give(own, run, shift);
    this.#app?.say(own ? 'Pasted what was copied last in this browser, as it did not let the menu read the clipboard. Ctrl+V (⌘V) also pastes what was copied elsewhere.'
      : 'The browser did not let the menu read the clipboard. Press Ctrl+V (⌘V) instead.');
  }

  /** Whether a paste is on its way. */
  get asking() { return this.#asked !== null; }

  /** Takes the paste events of the page from now on. Returns what ends it. */
  listen(app: PasteHost): () => void {
    this.#app = app;
    const heard = (e: ClipboardEvent) => {
      const asked = this.#asked;
      // Without a key press here, it is from the menu of the browser
      if (!asked && (document.activeElement?.closest(FIELDS) || document.querySelector(`[role=dialog][aria-modal=true]:not(${WELCOME})`))) return;
      const text = e.clipboardData?.getData('text/plain') ?? '', file = e.clipboardData?.files[0];
      e.preventDefault();
      e.stopPropagation();
      asked?.end();
      void this.#paste(text, asked?.run ?? (() => false), asked?.shift ?? false, file);
    };
    document.addEventListener('paste', heard, true);
    return () => { document.removeEventListener('paste', heard, true); this.#asked?.end(); this.#app = null; };
  }

  /** Opens a file with a song, an instrument or anything else copied, as if its text was pasted. */
  async open(f: File) {
    if (f.size > MAX_READ) { this.#app?.say(`${f.name} is too large to open.`); return; }
    const got = await readPastedText(await f.text().catch(() => ''));
    if ('error' in got) this.#app?.say(`${f.name}: ${got.error === NOTHING ? 'That is not a file this app understands.' : got.error}`);
    else await this.#take(got, () => false, false);
  }

  /** file: one on the clipboard, copied in the file manager, which some systems give with its name as the text. */
  async #paste(text: string, run: Paster, shift: boolean, file?: File) {
    const kept = this.#kept();
    if (kept && !kept.sent && !file) { this.#give(kept.thing, run, shift); return; }
    const got = await readPastedText(text);
    if ('error' in got) { if (file && got.error === NOTHING) this.#file(file); else this.#app?.say(got.error); return; }
    // Copied in this browser: with whole recordings, as they are here
    if (kept && got.copy === kept.id) { this.#give(kept.thing, run, shift); return; }
    await this.#take(got, run, shift);
  }

  /** Opens a file copied in the file manager, as one dropped on the tracks. */
  #file(f: File) {
    this.#app?.opening();
    if (this.#sound && isAudioFile(f)) this.#sound(f); else this.#app?.openFile(f);
  }

  /** Gives what was read to who takes it, once its samples are here. */
  async #take(got: Pasted, run: Paster, shift: boolean) {
    const missing = () => samplesOfThing(got.thing).filter(id => !isBuiltin(id) && !storedSample(id)).length;
    if (got.samples && this.#app && missing()) { this.#app.say('Loading samples…'); await importSamples(this.#app.ctx, got.samples); }
    const gone = missing();
    this.#give(got.thing, run, shift);
    if (gone) this.#app?.say(`${gone === 1 ? 'A sample' : `${gone} samples`} did not come along, so some of it is silent. Export a file in the other browser to bring all.`);
  }

  #give(thing: Thing | null, run: Paster, shift: boolean) {
    if (!thing) { this.#app?.say(NOTHING); return; }
    this.#app?.opening();
    if (!run(thing, shift) && !this.#pasters.get(thing.kind)?.(thing, shift)) this.#app?.say('Show the tracks to paste this.');
  }
}

/** The app's one clipboard. */
export const appClipboard = new AppClipboard();

/** For a key that a view has carried out: keeps the browser from acting on it too, unless it is to send a paste. */
export const holdKey = (e: { preventDefault(): void }) => { if (!appClipboard.asking) e.preventDefault(); };
