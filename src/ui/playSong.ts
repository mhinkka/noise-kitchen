// Playing and stopping the song, as the Play button, the Space key and a MIDI controller do it.
import type { Engine } from '../audio/Engine';
import { setSettings } from './settings';

/** Plays the song from the playhead, or from its start when it is at the end; stops it if it plays. */
export function playOrStop(engine: Engine) {
  if (engine.transport.playing) engine.transport.stop();
  else playSong(engine);
}

/** Plays the song from beat `from`, or from the playhead (its start when it is at the end). Playing already, it moves there. */
export function playSong(engine: Engine, from?: number) {
  const { transport } = engine;
  // Play also ends a pause, as nothing would be heard otherwise
  engine.setOn(true);
  setSettings({ paused: false });
  if (from !== undefined) transport.seek(from);
  else if (transport.atEnd) transport.seek(0);
  if (!transport.playing) transport.play();
}
