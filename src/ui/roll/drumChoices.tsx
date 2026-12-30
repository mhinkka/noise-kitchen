// Choosing which drums have a row and which pads play them: the list and its buttons, for the kit in the drum editor (drumPicker.tsx) and for the
// layout that new kits start with (ui/newKitSettings.tsx). Whose layout it is, it does not know: it is given a way to change it (Strategy).
import type { DrumLayout, Patch } from '../../core/types';
import { withDrumShown, withShownDrums } from '../../core/drumLayout';
import { drumsOnPads } from '../../core/padMap';
import { ALL_DRUMS } from '../../core/rollRows';
import { updateInstrument } from '../../core/song';
import { drumNameTip } from '../drumTip';
import { useDrumNames, type DrumNames } from '../kit/drumNames';
import { padLine } from '../padLine';
import type { SongEdits } from '../tracks/songEdits';
import type { PadsNow } from '../usePads';
import { PadField, PadSets } from './drumPads';

/** The velocity a drum is heard at from the list. */
const VELOCITY = 0.8;

/** Changes the instrument that holds a layout; label: what was done, for Undo where there is one. */
export type ChangeLayout = (fn: (p: Patch) => Patch, label: string) => void;

/** Changes the layout of a track's drum kit, each time as one undo step. edits: those of the song itself, also for a clip of the grid. */
export const changeOnTrack = (edits: SongEdits, trackId: string): ChangeLayout => (fn, label) => edits.change(s => updateInstrument(s, trackId, fn), label);

/** The changes of which drums have a row. rows: those that have one now; name: what the drums are called. */
export function drumRowEdits(change: ChangeLayout, rows: readonly number[], name: DrumNames) {
  const put = (shown: readonly number[] | undefined, label: string) => change(p => withShownDrums(p, shown), label);
  return {
    put,
    show: (drums: readonly number[]) => put([...rows, ...drums], drums.length === 1 ? `Showed ${name(drums[0])}` : `Showed ${drums.length} drums`),
    toggle: (drum: number, on: boolean) => change(p => withDrumShown(p, rows, drum, on), `${on ? 'Showed' : 'Hid'} ${name(drum)}`),
  };
}

/**
 * The list of drums with its buttons, each drum with a line in the colour of its pad. rows: the drums that have a row now; now: the pads there are; hits: how many each drum has, where there is
 * music; padOf: the drum whose pad is to be chosen first; hear: plays notes for as long as it is not told others, where there is a kit to play.
 */
export function DrumChoices({ layout, rows, now, hits, padOf, change, hear }: {
  layout?: DrumLayout; rows: readonly number[]; now: PadsNow; hits?: ReadonlyMap<number, number>; padOf?: number; change: ChangeLayout; hear?(notes: readonly { pitch: number; vel: number }[]): void;
}) {
  const name = useDrumNames(), { shown: chosen, pads } = layout ?? {}, { put, toggle } = drumRowEdits(change, rows, name), on = new Set(rows);
  const onPads = drumsOnPads(pads, now.device.padNotes);
  const list = [...new Set([...ALL_DRUMS, ...rows, ...(hits?.keys() ?? [])])].sort((a, b) => a - b), silent = () => hear?.([]);
  return (
    <>
      <div className="drumpick-sets">
        <button aria-pressed={!chosen} className={chosen ? undefined : 'on'} onClick={() => put(undefined, 'Showed the usual drums')}
          title="The common drums, and any other as soon as you use or play it">Usual</button>
        {hits && <button disabled={!hits.size} onClick={() => put([...hits.keys()], 'Showed the drums that are used')} title="Only the drums that the clips of this track have hits of">Those used</button>}
        {now.shown && <button disabled={!onPads.length} onClick={() => put(onPads, 'Showed the drums on the pads')} title="Only the drums that the pads of the controller play, as chosen below">On pads</button>}
        <button onClick={() => put(ALL_DRUMS, 'Showed all drums')} title="Every drum of the kit">All</button>
      </div>
      <ul>
        {list.map(d => (
          <li key={d} style={padLine(d)}>
            {hear && <button className="drumpick-hear" aria-label={`Play ${name(d)}`} onPointerDown={e => { if (e.button === 0) hear([{ pitch: d, vel: VELOCITY }]); }} onPointerUp={silent} onPointerLeave={silent} onPointerCancel={silent}
              onKeyDown={e => { if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) hear([{ pitch: d, vel: VELOCITY }]); }} onKeyUp={silent}>▶</button>}
            <label>
              <input type="checkbox" checked={on.has(d)} disabled={on.has(d) && on.size === 1} onChange={e => toggle(d, e.target.checked)} />
              <span {...drumNameTip(d, name(d))}>{name(d)}</span>
              {hits?.has(d) && <small>{hits.get(d)} {hits.get(d) === 1 ? 'hit' : 'hits'}</small>}
            </label>
            {now.shown && <PadField drum={d} pads={pads} now={now} change={change} atOnce={d === padOf} />}
          </li>
        ))}
      </ul>
      {now.shown && <PadSets rows={rows} pads={pads} now={now} change={change} />}
    </>
  );
}
