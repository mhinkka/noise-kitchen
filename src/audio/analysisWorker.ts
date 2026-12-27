// The worker that analyses sound (core/analysis/), so that the page goes on running meanwhile, built in and started as stretchWorker.ts is.
// audio/soundAnalysis.ts gives it its jobs.
import { analysed, melodyFound, type Analysis, type AnalysisJob, type MelodyFound, type MelodyJob } from '../core/analysis/analysed';
import { likenessFound, printFound, type LikenessFound, type LikenessJob, type PrintFound, type PrintJob } from '../core/analysis/likeness';
import { courseFound, type CourseFound, type CourseJob } from '../core/analysis/musicHeard';
import { drumsFound, type DrumsFound, type DrumsJob } from '../core/analysis/partsHeard';
import { serveJobs } from './workerRunner';

type Job = AnalysisJob | MelodyJob | LikenessJob | CourseJob | DrumsJob | PrintJob;
type Found = Partial<Analysis & MelodyFound & LikenessFound & CourseFound & DrumsFound & PrintFound>;

serveJobs((j: Job, progress): Found => ('music' in j ? courseFound(j, progress) : 'drums' in j ? drumsFound(j, progress) : 'melody' in j ? melodyFound(j) : 'like' in j ? likenessFound(j) : 'print' in j ? printFound(j) : analysed(j)),
  ({ picture, music }) => [...(picture ? [picture.levels, picture.average] : []), ...(music ? [music.starts, music.lows, music.tones] : [])].map(x => x.buffer as ArrayBuffer));
