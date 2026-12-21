// The master volume in the toolbar: a slider from silence to twice as loud, and how loud the left and the right are. Like a track's
// volume, it can follow a line along the song, drawn below the tracks (core/mixLines.ts).
import { useCallback, useRef } from 'react';
import type { Engine } from '../audio/Engine';
import { MASTER, masterLine } from '../core/mixLines';
import { MASTER_PARAM, MAX_MASTER_VOL, masterVol, setMasterVol, type Song } from '../core/song';
import { LevelMeter } from './levelMeter';
import { MixSlider, type SliderLine } from './mixSlider';
import type { SongEdits } from './tracks/songEdits';
import type { OpenLines } from './useLines';

/** Where the master volume's line is kept. */
const AT = { module: MASTER, param: 'vol' };

/** The slider and the meter. The volume belongs to the song, so it is saved and exported with it. lines: starts and removes its line; upright: as the master fader of the mixer. */
export function MasterVolume({ engine, song, edits, lines, upright }: { engine: Engine; song: Song; edits: SongEdits; lines: Pick<OpenLines, 'automateMix' | 'removeMixLine'>; upright?: boolean }) {
  const read = useCallback(() => engine.loudness(), [engine]);
  const vol = masterVol(song), percent = `${Math.round(vol * 100)}%`, out = useRef<HTMLOutputElement>(null);
  const line: SliderLine = {
    engine, id: MASTER, pd: MASTER_PARAM, lined: !!masterLine(song),
    onAutomate: () => lines.automateMix('', AT), onRemove: () => lines.removeMixLine('', AT),
    onHeard: v => { if (out.current) out.current.textContent = `${Math.round(v * 100)}%`; },
  };
  return (
    <span className={'mvol' + (upright ? ' upright' : '')} role="group" aria-label="Master volume">
      <LevelMeter read={read} label="How loud the whole output is, left and right. Red is the loudest it gets." />
      <MixSlider label="Master volume" short="Master" title="Master volume: how loud the whole song is, also when it is exported. Double-click for 100%. Right-click to make it follow a line."
        value={vol} min={0} max={MAX_MASTER_VOL} text={percent} reset={1} edits={edits} onValue={setMasterVol} line={line} upright={upright} />
      <output ref={out}>{percent}</output>
    </span>
  );
}
