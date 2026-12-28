// Playing and stopping the song, as the Play button, the Space key and a MIDI controller do it.
import type { Engine } from '../audio/Engine';
import { soundOn } from './soundOn';

/** Stops the song if it plays; otherwise plays it as playSong does, or in the way given. */
export function playOrStop(engine: Engine, play = () => playSong(engine)) {
  if (engine.transport.playing) engine.transport.stop();
  else play();
}

/** Plays the song from beat `from`, or from the playhead (its start when it is at the end). Playing already, it moves there. */
export function playSong(engine: Engine, from?: number) {
  const { transport } = engine;
  soundOn(engine);
  if (from !== undefined) transport.seek(from);
  else if (transport.atEnd) transport.seek(0);
  if (!transport.playing) transport.play();
}
