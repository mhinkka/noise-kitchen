// When the metronome clicks, by the settings: with a recording, all the time, or never.
import type { Settings } from './settings';

export const metronomeWhen = ({ metronome, metronomeAlways }: Pick<Settings, 'metronome' | 'metronomeAlways'>): 'recording' | 'always' | 'off' =>
  (!metronome ? 'off' : metronomeAlways ? 'always' : 'recording');
