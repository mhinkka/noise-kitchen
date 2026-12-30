// The panel where the user picks which drums have a row in the drum editor, and which pads play them (drumChoices.tsx), and the button that opens it, in the corner over the names. What is chosen is kept
// with the instrument; the rules are in core/drumLayout.ts.
import { useMemo } from 'react';
import { countHits } from '../../core/drumLayout';
import { allClips } from '../../core/slots';
import type { Track } from '../../core/song';
import { ModuleMenu } from '../moduleMenu';
import type { SongEdits } from '../tracks/songEdits';
import type { PadsNow } from '../usePads';
import { changeOnTrack, DrumChoices } from './drumChoices';
import { NewKits } from './newKits';

/** The button that opens the panel, lit while the drums are chosen. */
export function DrumsButton({ track, open, onOpen }: { track: Track; open: boolean; onOpen(x: number, y: number): void }) {
  const shown = track.instrument.drums?.shown;
  return (
    <button className={'tl-metro' + (shown ? ' on' : '')} aria-haspopup="dialog" aria-expanded={open}
      onClick={e => { const r = e.currentTarget.getBoundingClientRect(); onOpen(r.left, r.bottom + 4); }}
      title={shown ? `Drums: only the ${shown.length} you chose ${shown.length === 1 ? 'has a row' : 'have rows'}. Click to choose others.` : 'Drums: click to choose which drums have a row. Now the common ones do, and all that are used or played here.'}>
      <i className="swled" />Drums…</button>
  );
}

/** The panel at a place on the screen. rows: the drums that have a row now; now: the pads there are; padOf: the drum whose pad is to be chosen first; hear: plays notes for as long as it is not told others. */
export function DrumPicker({ x, y, track, rows, now, padOf, edits, hear, onClose }: {
  x: number; y: number; track: Track; rows: readonly number[]; now: PadsNow; padOf?: number; edits: SongEdits; hear(notes: readonly { pitch: number; vel: number }[]): void; onClose(): void;
}) {
  const hits = useMemo(() => countHits(allClips(track).flatMap(c => c.notes)), [track]), layout = track.instrument.drums;
  return (
    <ModuleMenu x={x} y={y} title="Drums shown" items={[]} onPick={() => {}} onClose={onClose}>
      <div className={'drumpick' + (now.shown ? ' has-pads' : '')}>
        <DrumChoices layout={layout} rows={rows} now={now} hits={hits} padOf={padOf} change={changeOnTrack(edits, track.id)} hear={hear} />
        <NewKits layout={layout} />
        <p>Kept with the instrument. Hiding a drum takes no hits away.</p>
      </div>
    </ModuleMenu>
  );
}
