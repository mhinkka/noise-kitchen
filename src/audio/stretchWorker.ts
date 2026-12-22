// The worker that stretches recordings (core/stretch.ts), so that the page goes on running meanwhile. It is built into the app's one file and
// started from a blob: address, which the page's Content Security Policy allows. audio/fittedTakes.ts talks to it.
import { stretch, type TimeMap } from '../core/stretch';

/** What the worker is asked to do: a recording's channels, how to stretch them, and how long the result is, in seconds. */
export interface StretchJob { id: number; channels: Float32Array[]; rate: number; map: TimeMap; secs: number }
/** What it answers: the new channels. */
export interface StretchDone { id: number; channels: Float32Array[] }

const scope = self as unknown as { onmessage: (e: MessageEvent<StretchJob>) => void; postMessage(m: StretchDone, transfer: Transferable[]): void };
scope.onmessage = ({ data: { id, channels, rate, map, secs } }) => {
  const out = stretch(channels, rate, map, secs);
  scope.postMessage({ id, channels: out }, out.map(c => c.buffer as ArrayBuffer));
};
