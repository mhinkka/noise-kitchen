// All that is worked out of a sound at once: what was measured, and its picture where one is wanted.
import { soundFacts, type SoundFacts } from './soundFacts';
import { oneChannel, spectrogram, type Spectrogram } from './spectrogram';

/** A sound to analyse. picture: whether its spectrogram is wanted too. */
export interface AnalysisJob { channels: Float32Array[]; rate: number; picture: boolean }
/** What came of it. */
export interface Analysis { facts: SoundFacts; picture?: Spectrogram }

/** Works it out. */
export const analysed = ({ channels, rate, picture }: AnalysisJob): Analysis =>
  ({ facts: soundFacts(channels, rate), ...(picture ? { picture: spectrogram(oneChannel(channels), rate) } : {}) });
