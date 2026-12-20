// The master volume in the toolbar: a slider from silence to twice as loud, and how loud the left and the right are.
import { useCallback } from 'react';
import type { Engine } from '../audio/Engine';
import { MAX_MASTER_VOL, masterVol, setMasterVol, type Song } from '../core/song';
import { LevelMeter } from './levelMeter';
import { MixSlider } from './mixSlider';
import type { SongEdits } from './tracks/songEdits';

/** The slider and the meter. The volume belongs to the song, so it is saved and exported with it. */
export function MasterVolume({ engine, song, edits }: { engine: Engine; song: Song; edits: SongEdits }) {
  const read = useCallback(() => engine.loudness(), [engine]);
  const vol = masterVol(song), percent = `${Math.round(vol * 100)}%`;
  return (
    <span className="mvol" role="group" aria-label="Master volume">
      <LevelMeter read={read} label="How loud the whole output is, left and right. Red is the loudest it gets." />
      <MixSlider label="Master volume" short="Master" title="Master volume: how loud the whole song is, also when it is exported. Double-click for 100%."
        value={vol} min={0} max={MAX_MASTER_VOL} text={percent} reset={1} edits={edits} onValue={setMasterVol} />
      <output>{percent}</output>
    </span>
  );
}
