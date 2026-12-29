// Whether the microphone can be used, and if not, why: the page or the browser may not allow it, or there may be none. Those who show a
// control for it are told of every change (Observer), as when the user allows it or plugs one in.
import { forbiddenText, pageAsks, pageForbids } from './pageAccess';

/** Why there is no microphone at all here. */
export const NO_MIC = 'This browser offers no audio input here. It needs a secure (https) page.';

/** Whether this browser can open an audio input on this page. */
export const hasMicrophone = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

/** Whether opening the microphone failed as it was not allowed. */
export const isRefusal = (e: unknown) => ['NotAllowedError', 'SecurityError'].includes((e as DOMException)?.name);

/** The microphone permission: allowed, blocked, ask (the browser asks on first use), none (no microphone access at all, for example outside a secure page) or unknown (it will not say). */
export type MicPermission = 'allowed' | 'blocked' | 'ask' | 'none' | 'unknown';
/** What is known of the microphone. trouble: why it cannot be used, or null where it can or nothing speaks against it. */
export interface MicStatus { permission: MicPermission | null; trouble: string | null }

const FROM_STATE: Record<PermissionState, MicPermission> = { granted: 'allowed', denied: 'blocked', prompt: 'ask' };

/** Why the microphone cannot be used, or null. forbidden: whether the page around this one keeps it from the app; asks: whether that page asks the person about it, and so has been told no; inputs: how many there are, if known. */
export function micTrouble({ permission, forbidden, asks, inputs }: { permission: MicPermission | null; forbidden: boolean; asks?: boolean; inputs?: number }): string | null {
  if (permission === 'none') return NO_MIC;
  if (forbidden && asks) return 'The microphone is not allowed for this artifact. Allow it in the artifact’s Permissions menu on claude.ai and reload the page. The Claude mobile apps do not offer it: use Noise Kitchen’s own web page there.';
  if (forbidden) return forbiddenText('microphones');
  if (permission === 'blocked') return 'The browser does not let this page use the microphone. Allow it in the browser’s settings for this site.';
  return inputs === 0 ? 'No microphone or line input is connected.' : null;
}

/** Watches the microphone from the first time someone asks. */
class MicAccess {
  #status: MicStatus = { permission: null, trouble: null };
  /** The permission as the browser last told it. */
  #told: MicPermission | null = null;
  #inputs?: number;
  #started = false;
  /** Whether opening it was refused since the page was loaded. */
  #refused = false;
  readonly #watchers = new Set<() => void>();

  /** What is known now: the same object until it changes. */
  readonly status = () => { this.#start(); return this.#status; };
  /** Calls cb when that changes. Returns a function that stops it. */
  readonly subscribe = (cb: () => void) => { this.#watchers.add(cb); return () => { this.#watchers.delete(cb); }; };

  /** Tells how opening the microphone went, which in some browsers is the only way to know. e: what went wrong, if anything. */
  opened(e?: unknown) {
    this.#start();
    this.#refused = !!e && isRefusal(e);
    if (!e) this.#set('allowed');
    else if (isRefusal(e) && pageForbids('microphone', true)) this.#set('blocked');
    void this.#count();
  }

  #start() {
    if (this.#started) return;
    this.#started = true;
    if (!hasMicrophone()) { this.#set('none'); return; }
    this.#set(null);
    // Not every browser can be asked about the microphone (older Firefox and Safari refuse the query)
    const asked = navigator.permissions?.query({ name: 'microphone' as PermissionName });
    if (!asked) this.#set('unknown');
    else asked.then(s => { const read = () => this.#set(FROM_STATE[s.state]); read(); s.addEventListener('change', read); }).catch(() => this.#set('unknown'));
    navigator.mediaDevices.addEventListener?.('devicechange', () => void this.#count());
    void this.#count();
  }

  /** Counts the inputs. Before the microphone is allowed, browsers still give one without a name if there is any. */
  async #count() {
    try { this.#inputs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput').length; } catch { this.#inputs = undefined; }
    this.#set(this.#told);
  }

  #set(told: MicPermission | null) {
    this.#told = told;
    const forbidden = pageForbids('microphone', told === 'blocked'), asks = pageAsks();
    // claude.ai asks on first use: until it was tried, nothing is known, and no inputs are told of either
    const open = forbidden && asks && !this.#refused && told !== 'none', permission = open ? 'ask' : told;
    const trouble = open ? null : micTrouble({ permission, forbidden, asks, inputs: this.#inputs });
    if (permission === this.#status.permission && trouble === this.#status.trouble) return;
    this.#status = { permission, trouble };
    this.#watchers.forEach(cb => cb());
  }
}

/** The microphone of this page. */
export const micAccess = new MicAccess();
