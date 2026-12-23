// The worker that stretches recordings (core/stretch.ts), so that the page goes on running meanwhile. It is built into the app's one file and
// started from a blob: address, which the page's Content Security Policy allows. audio/fittedTakes.ts gives it its jobs.
import { stretch, type TimeMap } from '../core/stretch';
import { serveJobs } from './workerRunner';

/** What the worker is asked to do: a recording's channels, how to stretch them, and how long the result is, in seconds. */
export interface StretchJob { channels: Float32Array[]; rate: number; map: TimeMap; secs: number }

serveJobs((j: StretchJob) => stretch(j.channels, j.rate, j.map, j.secs), out => out.map(c => c.buffer as ArrayBuffer));
