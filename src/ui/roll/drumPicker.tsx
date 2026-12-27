// The panel where the user picks which drums have a row in the drum view, and which pads play them (drumPads.tsx), and the button that opens it, in the corner over the names. What is chosen is kept
// with the instrument; the rules are in core/drumLayout.ts.
import { useMemo } from 'react';
import { countHits, withDrumShown, withShownDrums } from '../../core/drumLayout';
import { drumsOnPads } from '../../core/padMap';
import { ALL_DRUMS, drumName } from '../../core/rollRows';
import { allClips } from '../../core/slots';
import { updateInstrument, type Track } from '../../core/song';
import { ModuleMenu } from '../moduleMenu';
import type { SongEdits } from '../tracks/songEdits';
import { PadField, PadSets } from './drumPads';
import type { PadsNow } from '../usePads';

/** The velocity a drum is heard at from the panel. */
const VELOCITY = 0.8;

/** The changes of which drums have a row, each one undo step. rows: those that have one now. edits: those of the song itself, also for a clip of the grid. */
export function drumRowEdits(edits: SongEdits, trackId: string, rows: readonly number[]) {
  const put = (shown: readonly number[] | undefined, label: string) => edits.change(s => updateInstrument(s, trackId, p => withShownDrums(p, shown)), label);
  return {
    put,
    show: (drums: readonly number[]) => put([...rows, ...drums], drums.length === 1 ? `Showed ${drumName(drums[0])}` : `Showed ${drums.length} drums`),
    toggle: (drum: number, on: boolean) => edits.change(s => updateInstrument(s, trackId, p => withDrumShown(p, rows, drum, on)), `${on ? 'Showed' : 'Hid'} ${drumName(drum)}`),
  };
}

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
  const hits = useMemo(() => countHits(allClips(track).flatMap(c => c.notes)), [track]), { put, toggle } = drumRowEdits(edits, track.id, rows);
  const { shown: chosen, pads } = track.instrument.drums ?? {}, on = new Set(rows);
  const onPads = drumsOnPads(pads, now.device.padNotes);
  const list = [...new Set([...ALL_DRUMS, ...rows, ...hits.keys()])].sort((a, b) => a - b), silent = () => hear([]);
  return (
    <ModuleMenu x={x} y={y} title="Drums shown" items={[]} onPick={() => {}} onClose={onClose}>
      <div className={'drumpick' + (now.shown ? ' has-pads' : '')}>
        <div className="drumpick-sets">
          <button aria-pressed={!chosen} className={chosen ? undefined : 'on'} onClick={() => put(undefined, 'Showed the usual drums')}
            title="The common drums, and any other as soon as you use or play it">Usual</button>
          <button disabled={!hits.size} onClick={() => put([...hits.keys()], 'Showed the drums that are used')} title="Only the drums that the clips of this track have hits of">Those used</button>
          {now.shown && <button disabled={!onPads.length} onClick={() => put(onPads, 'Showed the drums on the pads')} title="Only the drums that the pads of the controller play, as chosen below">On pads</button>}
          <button onClick={() => put(ALL_DRUMS, 'Showed all drums')} title="Every drum of the kit">All</button>
        </div>
        <ul>
          {list.map(d => (
            <li key={d}>
              <button className="drumpick-hear" aria-label={`Play ${drumName(d)}`} onPointerDown={e => { if (e.button === 0) hear([{ pitch: d, vel: VELOCITY }]); }} onPointerUp={silent} onPointerLeave={silent} onPointerCancel={silent}
                onKeyDown={e => { if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) hear([{ pitch: d, vel: VELOCITY }]); }} onKeyUp={silent}>▶</button>
              <label>
                <input type="checkbox" checked={on.has(d)} disabled={on.has(d) && on.size === 1} onChange={e => toggle(d, e.target.checked)} />
                <span>{drumName(d)}</span>
                {hits.has(d) && <small>{hits.get(d)} {hits.get(d) === 1 ? 'hit' : 'hits'}</small>}
              </label>
              {now.shown && <PadField drum={d} pads={pads} now={now} trackId={track.id} edits={edits} atOnce={d === padOf} />}
            </li>
          ))}
        </ul>
        {now.shown && <PadSets rows={rows} pads={pads} now={now} trackId={track.id} edits={edits} />}
        <p>Kept with the instrument. Hiding a drum takes no hits away.</p>
      </div>
    </ModuleMenu>
  );
}
