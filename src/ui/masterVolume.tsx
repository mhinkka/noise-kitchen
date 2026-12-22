// The master volume, the first fader of the mixer: from silence to twice as loud, with how loud the left and the right are. Like a track's
// volume, it can follow a line along the song, drawn below the tracks (core/mixLines.ts).
import { useCallback, useRef } from 'react';
import type { Engine } from '../audio/Engine';
import { MASTER, masterLine } from '../core/mixLines';
import { MASTER_PARAM, MAX_MASTER_VOL, masterVol, setMasterVol, type Song } from '../core/song';
import { Fader, volumeText } from './fader';
import { MixSlider, type SliderLine } from './mixSlider';
import type { SongEdits } from './tracks/songEdits';
import type { OpenLines } from './useLines';

/** Where the master volume's line is kept. */
const AT = { module: MASTER, param: 'vol' };

/** The fader. The volume belongs to the song, so it is saved and exported with it. lines: starts and removes its line; live: whether its meter moves. */
export function MasterFader({ engine, song, edits, lines, live }: {
  engine: Engine; song: Song; edits: SongEdits; lines: Pick<OpenLines, 'automateMix' | 'removeMixLine'>; live: boolean;
}) {
  const read = useCallback(() => engine.loudness(), [engine]);
  const vol = masterVol(song), out = useRef<HTMLOutputElement>(null);
  const line: SliderLine = {
    engine, id: MASTER, pd: MASTER_PARAM, lined: !!masterLine(song),
    onAutomate: () => lines.automateMix('', AT), onRemove: () => lines.removeMixLine('', AT),
    onHeard: v => { if (out.current) out.current.textContent = volumeText(v); },
  };
  return (
    <Fader name="the whole output" read={live ? read : null} volume={vol} max={MAX_MASTER_VOL} out={out}>
      <MixSlider label="Master volume" short="Master" title="Master volume: how loud the whole song is, also when it is exported. Double-click for 100%. Right-click to make it follow a line."
        value={vol} min={0} max={MAX_MASTER_VOL} text={`${Math.round(vol * 100)}%`} reset={1} edits={edits} onValue={setMasterVol} line={line} upright />
    </Fader>
  );
}
