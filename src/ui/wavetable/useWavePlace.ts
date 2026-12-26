// Where in its wavetable the WAVE of the panel plays now, for its picture and its editor.
import { clamp } from '../../core/params';
import type { WaveAudio } from '../../modules/wave';
import { usePanel, useVoices } from '../context';

/** A getter for the place, from 0 to 1: where a cable last moved a voice, or else the knob, which may follow a line. */
export function useWavePlace(): () => number {
  const { mod, a } = usePanel(), voices = useVoices<WaveAudio>();
  return () => {
    const last = voices().map(v => v.position()).reduce((x, y) => (y.at > x.at ? y : x), { pos: 0, at: -1 });
    return clamp(last.at >= 0 ? last.pos : a.engine.automation.heard(a.engineId(mod.id), 'pos') ?? mod.params.pos, 0, 1);
  };
}
