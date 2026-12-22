// Ending a pause. Whatever is pressed in order to hear something does it, as Play, Record and the piano keys do: nothing would be heard otherwise.
import type { Engine } from '../audio/Engine';
import { setSettings } from './settings';

/** Switches all sound back on, if it was paused, also for the next visit. */
export function soundOn(engine: Pick<Engine, 'setOn'>) {
  engine.setOn(true);
  setSettings({ paused: false });
}
