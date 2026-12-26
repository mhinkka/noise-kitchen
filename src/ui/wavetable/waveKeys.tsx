// The keys at the bottom of the editor of wavetables. They play the instrument the WAVE is in, through the song's output, so that a wave is heard
// as it will sound there. The computer keyboard and a MIDI keyboard play it too, by themselves.
import { useEffect, useState } from 'react';
import { TrackPlayer } from '../../audio/trackPlayer';
import { trackOf } from '../../core/song';
import { useKeyLabels } from '../computerKeys';
import { usePanel } from '../context';
import { PianoKeys } from '../pianoKeys';
import { usePointerKeys } from '../pointerKeys';
import { usePressedKeys } from '../roll/pressedKeys';
import { soundOn } from '../soundOn';

/** The lowest key: C3. */
const LOWEST = 48, VELOCITY = 0.8;

/** The keys, or what to do where nothing takes notes. */
export function WaveKeys() {
  const { mod, a } = usePanel(), { engine } = a, track = trackOf(a.engineId(mod.id)) ?? '';
  const [down, setDown] = useState<number | null>(null), pressed = usePressedKeys(engine, track), letters = useKeyLabels(track);
  const [player] = useState(() => new TrackPlayer(engine, 'preview'));
  useEffect(() => () => player.allOff(), [player]);
  const handlers = usePointerKeys({
    press: () => soundOn(engine),
    on: p => { player.on(track, p, VELOCITY); setDown(p); },
    off: p => { player.off(p); setDown(null); },
  });
  if (!engine.receivers(track).length) return <p className="hint">Nothing in this instrument plays notes. To play the wave here, patch V/Oct and Gate of KEYS or TRACK IN into it, or unfreeze the track.</p>;
  return <PianoKeys base={LOWEST} isDown={p => down === p || pressed(p)} letter={p => letters.get(p)} handlers={handlers} />;
}
