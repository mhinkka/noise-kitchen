// The Mixer button of the toolbar, with a meter of how loud the whole output is, left and right. It shows the mixer in place of the timeline, and the timeline again.
import { useCallback } from 'react';
import type { Engine } from '../audio/Engine';
import { LevelMeter } from './levelMeter';
import { setSettings, useSettings } from './settings';

/** The button. The tracks are the mixer's place, so where only the instrument is on show, the two then share the screen. */
export function MixerButton({ engine }: { engine: Engine }) {
  const { view, mixer, present } = useSettings(), read = useCallback(() => engine.loudness(), [engine]);
  const hidden = view === 'instrument' || present, shown = mixer && !hidden;
  const toggle = () => setSettings({ mixer: !shown, present: false, ...(view === 'instrument' ? { view: 'split' } : {}) });
  return (
    // The second click of a double-click does not close what the first one opened
    <button className={'mvol' + (shown ? ' on' : '')} aria-pressed={shown} onClick={e => { if (e.detail < 2) toggle(); }}
      title={shown ? 'Mixer: every track as a strip with its fader, pan, sends and meter. Click to go back to the timeline.' : 'Mixer: show the master volume and every track as a strip with its fader, pan, sends and meter, in place of the timeline'}>
      <i className="swled" />
      <LevelMeter read={read} label="How loud the whole output is, left and right. Red is the loudest it gets." />
      <span>Mixer</span>
    </button>
  );
}
