// Playing and stopping the song, as the Play button, the Space key and a MIDI controller do it.
import type { Engine } from '../audio/Engine';
import { setSettings } from './settings';

/** Plays the song from the playhead, or from its start when it is at the end; stops it if it plays. */
export function playOrStop(engine: Engine) {
  const { transport } = engine;
  if (transport.playing) { transport.stop(); return; }
  // Play also ends a pause, as nothing would be heard otherwise
  engine.setOn(true);
  setSettings({ paused: false });
  if (transport.atEnd) transport.seek(0);
  transport.play();
}
