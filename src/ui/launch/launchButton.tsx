// The Launch button in the toolbar of the tracks: shows the grid of clips to launch in place of the timeline, and the timeline again.
import type { Engine } from '../../audio/Engine';
import { setSettings, useSettings } from '../settings';
import { useLaunchState } from './useLaunch';

/** The button. A dot beside its name says that something launched plays, while the timeline shows. */
export function LaunchButton({ engine }: { engine: Engine }) {
  const { launch, mixer } = useSettings(), on = launch && !mixer, playing = Object.keys(useLaunchState(engine).tracks).length > 0;
  return (
    <button className={'tl-metro' + (on ? ' on' : '')} aria-pressed={on} onClick={() => setSettings({ launch: !on, mixer: false })}
      title={on ? 'Launch: clips in columns, one for each scene, which play from the next bar and repeat until you stop them. Click here for the timeline.'
        : `Launch: show a grid of clips to start and stop while the song plays, in place of the timeline${playing ? '. Some are playing now' : ''}`}><i className="swled" />Launch{playing && !on && <b className="lg-on" aria-label="Clips are playing" />}</button>
  );
}
