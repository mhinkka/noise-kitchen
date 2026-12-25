// The worker that stretches, transposes and turns round recordings (core/madeTake.ts), so that the page goes on running meanwhile. It is built into the app's one file and
// started from a blob: address, which the page's Content Security Policy allows. audio/fittedTakes.ts gives it its jobs.
import { makeTake, type TakeJob } from '../core/madeTake';
import { serveJobs } from './workerRunner';

serveJobs((j: TakeJob) => makeTake(j), out => out.map(c => c.buffer as ArrayBuffer));
