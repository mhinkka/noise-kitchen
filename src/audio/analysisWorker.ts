// The worker that analyses sound (core/analysis/), so that the page goes on running meanwhile, built in and started as stretchWorker.ts is.
// audio/soundAnalysis.ts gives it its jobs.
import { analysed, melodyFound, type Analysis, type AnalysisJob, type MelodyFound, type MelodyJob } from '../core/analysis/analysed';
import { serveJobs } from './workerRunner';

serveJobs((j: AnalysisJob | MelodyJob): Partial<Analysis & MelodyFound> => ('melody' in j ? melodyFound(j) : analysed(j)), ({ picture }) => (picture ? [picture.levels.buffer as ArrayBuffer, picture.average.buffer as ArrayBuffer] : []));
