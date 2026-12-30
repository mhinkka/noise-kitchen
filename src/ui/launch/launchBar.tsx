// The toolbar over the grid of clips to launch: stopping, going back to the timeline, when clips start, what the pads do, putting what was
// played into the song, and new scenes.
import { useState } from 'react';
import type { Engine } from '../../audio/Engine';
import { launchAt, LAUNCH_WHEN, launchedText, type LaunchWhen } from '../../core/launch';
import { addScene, hasSlots, scenesFromSections, scenesOf } from '../../core/launchGrid';
import { performed, type PutWhere } from '../../core/performed';
import { MAX_SCENES, type Song } from '../../core/song';
import { LAUNCH_SECTION } from '../../core/viewGuides';
import { useControllerDevice } from '../midi';
import { ModuleMenu } from '../moduleMenu';
import { setSettings, useSettings } from '../settings';
import { Toolbar } from '../toolbar';
import { rearrangeSong } from '../tracks/barEdits';
import type { SongEdits } from '../tracks/songEdits';
import { useLaunchState, usePerformance, usePressNow } from './useLaunch';

/** Makes a scene of each section of the song, and says what happened. */
export function sectionsToScenes(song: Song, edits: SongEdits, flash: (text: string) => void) {
  const made = scenesFromSections(song), n = scenesOf(made.song).length - scenesOf(song).length;
  if (!n) { flash(`A song can have ${MAX_SCENES} scenes at most.`); return; }
  edits.change(() => made.song, `Made ${n === 1 ? 'a scene' : `${n} scenes`} from the sections`);
  flash(`Made ${n === 1 ? 'a scene' : `${n} scenes`} from the sections. The timeline stays as it is.${made.lost ? ` ${made.lost} ${made.lost === 1 ? 'recording' : 'recordings'} found no place, as a track plays one at a time there.` : ''}${made.full ? ` There is room for ${MAX_SCENES}.` : ''}`);
}

/** The toolbar. */
export function LaunchBar({ engine, song, edits, flash }: { engine: Engine; song: Song; edits: SongEdits; flash(text: string): void }) {
  const { launcher } = engine.transport, state = useLaunchState(engine), past = usePerformance(engine), { launchWhen, padsLaunch } = useSettings();
  const active = Object.keys(state.tracks).length > 0, left = Object.values(state.tracks).some(t => t.now);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null), pads = !!useControllerDevice(d => d.pads.length > 0);
  const stop = usePressNow(() => launcher.stop()), back = usePressNow(() => launcher.back());
  const put = (where: PutWhere) => {
    if (launcher.active) engine.transport.stop();
    const p = launcher.performance();
    if (p && rearrangeSong(song, edits, flash, s => performed(s, p, where), 'Put what was launched into the song')) {
      launcher.forget();
      setSettings({ launch: false });
      flash(where === 'after' ? 'Put what you launched after the last bar, as clips on the timeline.' : 'Put what you launched over the bars it was played in, as clips on the timeline.');
    }
  };
  const says = launchedText(state, song);
  return <>
    <Toolbar id="launch" guide="tracks" section={LAUNCH_SECTION} className="viewbar lg-bar" nodes={{
      stop: <button {...stop} disabled={!active} title={`Stops every clip that was launched, ${launchAt(launchWhen)}`}><i className="lg-square" />Stop the clips</button>,
      back: <button {...back} disabled={!left} title={`Lets every track play its timeline again, ${launchAt(launchWhen)}`}>↩ Back to the timeline</button>,
      when: (
        <label className="tl-snap" title="When a clip or a scene starts or stops after you press it. A press a moment too late still counts.">Start
          <select value={launchWhen} onChange={e => setSettings({ launchWhen: e.target.value as LaunchWhen })}>{LAUNCH_WHEN.map(w => <option key={w.id} value={w.id}>{w.label}</option>)}</select>
        </label>
      ),
      pads: pads && (
        <button className={'tl-metro' + (padsLaunch ? ' on' : '')} aria-pressed={padsLaunch} onClick={() => setSettings({ padsLaunch: !padsLaunch })}
          title={padsLaunch ? 'Pads launch: while this grid shows, the pads of bank A launch scenes 1 to 8, and those of bank B the clips of the track on show. Click to play drums on them instead.' : 'Pads launch: click for the pads of your controller to launch scenes and clips while this grid shows, instead of playing drums'}><i className="swled" />Pads launch</button>
      ),
      says: says && <span className="lg-says" role="status">Playing {says}</span>,
      put: past && <button aria-haspopup="menu" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.left, y: r.bottom + 4 }); }}
        title="Puts what you launched into the song, as ordinary clips on the timeline, with the scenes as its sections">Put into the song…</button>,
      make: song.sections && <button disabled={scenesOf(song).length >= MAX_SCENES} onClick={() => sectionsToScenes(song, edits, flash)}
        title="Makes a scene of each section of the song, with what every track plays there. The timeline stays as it is.">{hasSlots(song) ? '+ Scenes from the sections' : 'Make scenes from the sections'}</button>,
      scene: <button disabled={scenesOf(song).length >= MAX_SCENES} onClick={() => edits.change(s => addScene(s), 'Added a scene')} title="Adds an empty scene after the others">+ Scene</button>,
    }} />
    {menu && <ModuleMenu x={menu.x} y={menu.y} title="Put what you launched into the song" onClose={() => setMenu(null)} onPick={act => put(act as PutWhere)}
      items={[
        { act: 'after', label: 'After the last bar', tip: 'It becomes a new part at the end of the song. Nothing else changes.' },
        { act: 'inPlace', label: 'Over the bars it was played in', tip: 'It takes the place of what the launched tracks have on the timeline there.' },
      ]} />}
  </>;
}
