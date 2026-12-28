// Playing and stopping the song, as the Play button, the Space key and a MIDI controller do it.
import type { Engine } from '../audio/Engine';
import { soundOn } from './soundOn';

/** Stops the song if it plays; otherwise plays it as playSong does, or in the way given. */
export function playOrStop(engine: Engine, play = () => playSong(engine)) {
  if (engine.transport.playing) engine.transport.stop();
  else play();
}

/** Where the song starts without being told: at the start of the loop if the playhead is outside it, or at its own start if the playhead is at its end. undefined: where the playhead is. */
function startOf({ loop, atEnd, at }: { loop?: { start: number; end: number }; atEnd: boolean; at: number }): number | undefined {
  if (loop) return at < loop.start || at >= loop.end ? loop.start : undefined;
  return atEnd ? 0 : undefined;
}

/** Plays the song from beat `from`, or from the playhead, unless that is outside the loop or at the end of the song. Playing already, it moves to `from`. */
export function playSong(engine: Engine, from?: number) {
  const { transport } = engine;
  soundOn(engine);
  const start = from ?? (transport.playing ? undefined : startOf({ loop: transport.loop, atEnd: transport.atEnd, at: transport.position() }));
  if (start !== undefined) transport.seek(start);
  if (!transport.playing) transport.play();
}
