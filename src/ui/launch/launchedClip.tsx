// Launching the clip of the grid that is open in the piano roll, whose own play button this is then.
import type { Engine } from '../../audio/Engine';
import { launchAt, slotState, type SlotState } from '../../core/launch';
import { sceneName, slotPlace } from '../../core/launchGrid';
import type { Song } from '../../core/song';
import { useSettings } from '../settings';
import { useLaunchState, usePressNow } from './useLaunch';

/** The clip open in the piano roll: its scene, what goes on there, how far it is, and what starts and stops it. */
export interface LaunchedClip { scene: string; is: SlotState; phase(): number | undefined; toggle(): void }

/** song: the one the clip is really in; launch: a press on a place of the grid. */
export function useLaunchedClip(engine: Engine, song: Song, clipId: string, launch?: (trackId: string, sceneId: string) => void): LaunchedClip {
  const state = useLaunchState(engine), at = launch && slotPlace(song, clipId);
  if (!at) return { scene: '', is: 'empty', phase: () => undefined, toggle: () => {} };
  const { launcher } = engine.transport;
  return {
    scene: sceneName(song, at.sceneId), is: slotState(state, song, at.trackId, at.sceneId),
    phase: () => (launcher.state().tracks[at.trackId]?.now?.scene === at.sceneId ? launcher.phase(at.trackId) : undefined),
    toggle: () => launch(at.trackId, at.sceneId),
  };
}

/** The button. It looks as the play button of the piano roll does for other clips. */
export function LaunchClipButton({ clip: { is, scene, toggle } }: { clip: LaunchedClip }) {
  const press = usePressNow(toggle), { launchWhen } = useSettings(), on = is === 'plays' || is === 'stops';
  return (
    <span className="tgroup tport roll-play">
      <button {...press} className={on ? 'on' : ''} aria-pressed={on} aria-label={on ? 'Stop the clip' : 'Launch the clip'}
        title={on ? `Stops this clip ${launchAt(launchWhen)} (Shift+Space)` : is === 'waits' ? 'It waits for its turn. Press again to take it back.' : `Launches this clip of ${scene}: it repeats until you stop it (Shift+Space). Record then adds what you play to it.`}>
        <svg viewBox="0 0 10 10" width="12" height="12" aria-hidden="true"><path fill="currentColor" d={on ? 'M2 2h6v6H2z' : 'M2.5 1.2 8.8 5 2.5 8.8z'} /></svg>
      </button>
    </span>
  );
}
