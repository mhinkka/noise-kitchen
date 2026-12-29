// The button that pauses all sound, and resumes it, after Play in the main toolbar. It pauses the whole audio engine, so every
// track is silent, also one played live on the rack. Play, Record and the piano keys end a pause by themselves (soundOn.ts).
import { useSyncExternalStore } from 'react';
import type { Engine } from '../audio/Engine';
import { setSettings } from './settings';

/** Pause, lit while sound is paused or the browser holds it back until a click. The icon stays, as the one for resuming would look like Play beside it. */
export function PauseButton({ engine }: { engine: Engine }) {
  const on = useSyncExternalStore(engine.subscribe, engine.isRunning);
  return (
    <button className={on ? '' : 'held'} aria-label="Pause all sound" aria-pressed={!on}
      title={on ? 'Pause all sound, of every track: nothing is computed until you resume, or play the song'
        : engine.isOff() ? 'All sound is paused. Click to resume it.' : 'The browser is holding sound until you click: resume it'}
      onClick={() => { engine.setOn(!on); setSettings({ paused: on }); }}>
      <svg viewBox="0 0 10 10" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M2 1.5h2v7H2zM6 1.5h2v7H6z" /></svg>
    </button>
  );
}
