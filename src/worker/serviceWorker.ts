// The service worker: joins the browser's events to the rules of the offline copy (offlineCopy.ts). tools/offline.ts builds it into sw.js,
// the one script beside the page, as a browser only takes a service worker from a file of its own.
import { OfflineCopy, type Asked } from './offlineCopy';

/** What the worker uses of its surroundings, which the types of the page do not tell of. */
interface LastingEvent extends Event { waitUntil(work: Promise<unknown>): void }
interface AskEvent extends LastingEvent { request: Request; respondWith(answer: Promise<Response>): void }
interface WorkerScope {
  registration: { scope: string }; clients: { claim(): Promise<void> }; skipWaiting(): Promise<void>;
  addEventListener(type: 'install' | 'activate', run: (e: LastingEvent) => void): void;
  addEventListener(type: 'fetch', run: (e: AskEvent) => void): void;
}
const scope = self as unknown as WorkerScope;

const copy = new OfflineCopy({
  caches, home: scope.registration.scope, wait: ms => new Promise(done => setTimeout(done, ms)),
  fetch: (asked: string | Asked) => fetch(asked as string | Request),
});

// A new worker takes over at once: the page comes from the network anyway, so none is ever paired with a worker it does not suit
scope.addEventListener('install', e => e.waitUntil(copy.make().then(() => scope.skipWaiting())));
scope.addEventListener('activate', e => e.waitUntil(scope.clients.claim()));
scope.addEventListener('fetch', e => {
  const answer = copy.answer(e.request);
  if (!answer) return;
  e.respondWith(answer.response);
  e.waitUntil(answer.kept);
});
