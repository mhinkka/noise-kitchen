// The worker that analyses sound (core/analysis/), so that the page goes on running meanwhile, built in and started as stretchWorker.ts is.
// audio/soundAnalysis.ts gives it its jobs.
import { analysed, type AnalysisJob } from '../core/analysis/analysed';
import { serveJobs } from './workerRunner';

serveJobs((j: AnalysisJob) => analysed(j), ({ picture }) => (picture ? [picture.levels.buffer as ArrayBuffer, picture.average.buffer as ArrayBuffer] : []));
