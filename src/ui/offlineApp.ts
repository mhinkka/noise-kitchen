// The app as something installed: whether this browser keeps a copy that opens without a network, and whether it offers to install the app
// (an Observer store). The copy is kept by the service worker, src/worker/. See decision 105.
import { useSyncExternalStore } from 'react';

/** copy: whether the app opens without a network here; 'none' where no copy is kept. install: whether the browser lets the page ask to be installed. */
export interface OfflineState { copy: 'none' | 'making' | 'ready' | 'failed'; install: 'none' | 'offered' | 'done' }

/** The browser's offer to install, as Chrome and Edge give it. */
interface InstallOffer extends Event { prompt(): Promise<unknown>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

/**
 * Whether a copy is kept on a page like this one. Not in the frame of another site, nor in the claude.ai artifact, which has no service worker, nor
 * on plain localhost, where a build is tried out: with the server stopped, an old copy would open as if it were the new one. A name such as
 * app.localhost has it, for trying this.
 */
export function keepsCopy({ secure, host, framed, build }: { secure: boolean; host: string; framed: boolean; build: boolean }): boolean {
  return build && secure && !framed && !['localhost', '127.0.0.1', '[::1]'].includes(host);
}

/** The store. */
export class OfflineApp {
  #state: OfflineState = { copy: 'none', install: 'none' };
  #offer?: InstallOffer;
  readonly #listeners = new Set<() => void>();

  /** How it stands now. */
  readonly state = () => this.#state;
  /** Has a function called at every change; returns what stops that. */
  readonly subscribe = (fn: () => void) => { this.#listeners.add(fn); return () => { this.#listeners.delete(fn); }; };

  /** Listens for the browser's offer, and has the copy kept once the app is shown. build: whether this is a build with a service worker. */
  start(build: boolean) {
    const framed = window.top !== window;
    if (!build || framed) return;
    if (matchMedia('(display-mode: standalone)').matches) this.#set({ install: 'done' });
    addEventListener('beforeinstallprompt', e => {
      e.preventDefault(); // else some phones show a banner over the app
      this.#offer = e as InstallOffer;
      this.#set({ install: 'offered' });
    });
    addEventListener('appinstalled', () => {
      this.#offer = undefined;
      this.#set({ install: 'done' });
      // Asks the browser not to clear the songs of an installed app when it needs room
      void navigator.storage?.persist?.().catch(() => {});
    });
    if (!('serviceWorker' in navigator) || !keepsCopy({ secure: isSecureContext, host: location.hostname, framed, build })) return;
    const keep = () => void this.#keep(navigator.serviceWorker);
    if (document.readyState === 'complete') keep(); else addEventListener('load', keep, { once: true });
  }

  /** Asks the user to install the app, in the browser's own dialog. An offer can be used once; the browser makes another if it is declined. */
  async install(): Promise<void> {
    const offer = this.#offer;
    if (!offer) return;
    this.#offer = undefined;
    await offer.prompt();
    const { outcome } = await offer.userChoice;
    if (this.#state.install === 'offered' && !this.#offer) this.#set({ install: outcome === 'accepted' ? 'done' : 'none' });
  }

  async #keep(workers: ServiceWorkerContainer) {
    this.#set({ copy: 'making' });
    try {
      const reg = await workers.register('sw.js', { updateViaCache: 'none' }), worker = reg.installing ?? reg.waiting;
      const done = !!reg.active || !worker || await new Promise<boolean>(tell => {
        const look = () => { if (worker.state === 'activated') tell(true); else if (worker.state === 'redundant') tell(false); };
        worker.addEventListener('statechange', look);
        look();
      });
      this.#set({ copy: done ? 'ready' : 'failed' });
    } catch { this.#set({ copy: 'failed' }); } // blocked by the browser, as in some private windows
  }

  #set(change: Partial<OfflineState>) {
    this.#state = { ...this.#state, ...change };
    this.#listeners.forEach(fn => fn());
  }
}

/** The app's own. */
export const offlineApp = new OfflineApp();

/** How it stands, kept current in a component. */
export const useOfflineApp = () => useSyncExternalStore(offlineApp.subscribe, offlineApp.state);
