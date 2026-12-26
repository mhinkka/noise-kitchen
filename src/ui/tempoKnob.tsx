// The Tempo knob of the sequencers and CLOCK. While the song sets their tempo, it shows the song's.
import { useSyncExternalStore } from 'react';
import { usePanel } from './context';
import { K } from './controls';

/**
 * The knob for parameter "bpm" of the module being rendered. clock: the module's clock input, if it has
 * one; with a cable there the module keeps to the cable, not the song.
 */
export function TempoK({ size, clock }: { size?: 'lg' | 'md' | 'sm'; clock?: string }) {
  const { mod, a } = usePanel();
  const { engine } = a, id = a.engineId(mod.id);
  /** The song's tempo while it sets this module's, otherwise null. */
  const songTempo = () => {
    const { transport } = engine;
    const cabled = clock !== undefined && !!engine.get(id)?.isPatched(clock);
    return transport.playing && transport.follows(id) && !cabled ? transport.bpm : null;
  };
  const bpm = useSyncExternalStore(engine.transport.subscribe, songTempo);
  return <K p="bpm" size={size} lock={bpm === null ? undefined
    : { value: bpm, tip: 'The song sets the tempo while it plays. The knob’s own tempo comes back when the song stops. To keep this track on its own tempo, switch off F (Follow) in the track list.' }} />;
}
