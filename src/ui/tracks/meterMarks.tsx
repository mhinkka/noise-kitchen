// The song's changes of the bar length on the ruler: a mark for each, which can be dragged, and the menu that chooses a length.
import { barAt } from '../../core/bars';
import { barLengths, meterName, meterOf } from '../../core/meter';
import { moveMeter, putMeter, putMeterFor, removeMeter } from '../../core/meterEdits';
import type { Song } from '../../core/song';
import { ModuleMenu, type MenuChild } from '../moduleMenu';
import { barNumber } from './barEdits';
import { RulerMarks, type StripView } from './rulerMarks';
import type { SongEdits } from './songEdits';

/** The marks, from the bar length the song starts with on. onOpen: asks for the length from a beat on, at a place on the screen. */
export function MeterMarks({ song, onOpen, ...strip }: StripView & { song: Song; onOpen(x: number, y: number, beat: number): void }) {
  return (
    <div className="tl-tempos tl-meters">
      <RulerMarks {...strip} className="tl-tempo tl-meter" move={moveMeter} moved="Moved a change of the bar length" onOpen={onOpen}
        marks={[{ beat: 0, beatsPerBar: song.beatsPerBar }, ...(song.meters ?? [])].map(({ beat, beatsPerBar }) => {
          const { beats, unit } = meterOf(beatsPerBar);
          return {
            beat, text: `${beats}/${unit}`, fixed: beat === 0, name: `Bars of ${meterName(beatsPerBar)} from bar ${barNumber(song, beat)}`,
            tip: `Bars of ${meterName(beatsPerBar)} from here on. Click to change it${beat ? '; drag to move it to another bar' : ''}.`,
          };
        })} />
    </div>
  );
}

/** Asks for the bar length from the bar a beat is in, up to the next change. */
export function MeterMenu({ x, y, beat, song, edits, onClose }: { x: number; y: number; beat: number; song: Song; edits: SongEdits; onClose(): void }) {
  const { start, length } = barAt(song, beat), number = barNumber(song, start);
  const pick = (act: string) => {
    if (act === 'remove') edits.change(s => removeMeter(s, start), 'Removed a change of the bar length');
    else if (Number(act) !== length) edits.change(s => putMeter(s, start, Number(act)), `Set the bars from bar ${number} on to ${meterName(Number(act))}`);
  };
  const onlyThis: MenuChild = {
    onChange: () => () => {},
    read: () => ({ entries: barLengths(length).filter(b => b !== length).map(b => ({
      key: String(b), label: meterName(b), onSelect: () => edits.change(s => putMeterFor(s, start, b, 1), `Set bar ${number} to ${meterName(b)}`),
    })) }),
  };
  return (
    <ModuleMenu x={x} y={y} title={start ? `Bars from bar ${number} on` : 'Bars at the start'} onClose={onClose} onPick={pick}
      items={[...barLengths(length).map(b => ({ act: String(b), label: meterName(b), checked: b === length })),
        { act: 'one', label: `Only bar ${number}`, sep: true, child: onlyThis, tip: `The bars after it go on at ${meterName(length)}.` },
        ...(song.meters?.some(m => m.beat === start) ? [{ act: 'remove', label: 'Remove this change', tip: 'The bars before it go on as they are.' }] : [])]} />
  );
}
