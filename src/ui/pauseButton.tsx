// The button that pauses all sound, and resumes it. It is in the instrument view's toolbar, as it serves playing the rack live: Play and
// Record end a pause by themselves (playSong.ts, useRecording.ts). It pauses the whole audio engine, so every track is silent.
import { useSyncExternalStore } from 'react';
import type { Engine } from '../audio/Engine';
import { setSettings } from './settings';

/** Pause, or Resume while sound is paused or the browser holds it back until a click. */
export function PauseButton({ engine }: { engine: Engine }) {
  const on = useSyncExternalStore(engine.subscribe, engine.isRunning);
  return (
    <button className={'power pause' + (on ? ' on' : '')}
      title={on ? 'Pause all sound, of every track: nothing is computed until you resume, or play the song'
        : engine.isOff() ? 'Resume sound' : 'The browser is holding sound until you click: resume it'}
      onClick={() => { engine.setOn(!on); setSettings({ paused: on }); }}>
      <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
        {on ? <path d="M2 1.5h2v7H2zM6 1.5h2v7H6z" /> : <path d="M2.5 1.2 8.8 5 2.5 8.8z" />}
      </svg>
      {on ? 'Pause' : 'Resume'}
    </button>
  );
}
