// The worker that measures and levels the sound of an export (core/mastering.ts), built in and started as stretchWorker.ts is.
// audio/masteringDesk.ts gives it its jobs.
import { mastered } from '../core/mastering';
import { serveJobs } from './workerRunner';

serveJobs(mastered, r => (r.channels ?? []).map(c => c.buffer as ArrayBuffer));
