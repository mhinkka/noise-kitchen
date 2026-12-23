// All that is worked out of a sound at once: what was measured, and its picture where one is wanted.
import { melodyOf, type Melody } from './melody';
import { soundFacts, type SoundFacts } from './soundFacts';
import { oneChannel, spectrogram, type Spectrogram } from './spectrogram';

/** A sound to analyse. picture: whether its spectrogram is wanted too. */
export interface AnalysisJob { channels: Float32Array[]; rate: number; picture: boolean }
/** What came of it. */
export interface Analysis { facts: SoundFacts; picture?: Spectrogram }

/** A sound to find the melody of: a job of its own, as few need it. */
export interface MelodyJob { channels: Float32Array[]; rate: number; melody: true }
/** What came of it. */
export interface MelodyFound { melody: Melody | null }
/** Finds it. */
export const melodyFound = ({ channels, rate }: MelodyJob): MelodyFound => ({ melody: melodyOf(oneChannel(channels), rate) });

/** Works it out. */
export const analysed = ({ channels, rate, picture }: AnalysisJob): Analysis =>
  ({ facts: soundFacts(channels, rate), ...(picture ? { picture: spectrogram(oneChannel(channels), rate) } : {}) });
