// The worker that prepares loaded wavetables and finds the waves in a recording (core/wavetableFrom.ts), built in and started as stretchWorker.ts is.
// audio/loadedTables.ts gives it its jobs.
import { waveWork } from '../core/wavetableFrom';
import { serveJobs } from './workerRunner';

serveJobs(waveWork, r => (r && 'data' in r ? [r.data.buffer as ArrayBuffer] : []));
