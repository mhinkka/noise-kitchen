// The pads in the panel of the drum view: the field of each drum that says which pad plays it, and the buttons that lay out all pads at once. The rules
// are in core/padMap.ts.
import { useEffect, useRef, useState } from 'react';
import type { MidiDevice } from '../../core/midiDevices';
import { drumOfPad, layOnPads, padsOf, putOnPad, takeOffPads, withPads, type Pads } from '../../core/padMap';
import { drumName } from '../../core/rollRows';
import { updateInstrument } from '../../core/song';
import type { SongEdits } from '../tracks/songEdits';
import { TeachPads } from './teachPads';
import { padPlaces } from '../padPlaces';
import { useStruckPad, type PadsNow } from '../usePads';

/** The changes of what the pads of a device play, each one undo step. */
export function padEdits(edits: SongEdits, trackId: string, { padNotes, padName }: MidiDevice) {
  const change = (fn: (pads: Pads | undefined) => Pads | undefined, label: string) => edits.change(s => updateInstrument(s, trackId, p => withPads(p, fn(p.drums?.pads))), label);
  return {
    put: (drum: number, place: number, also = false) => change(pads => putOnPad(pads, place, drum, padNotes, also), `Put ${drumName(drum)} on pad ${padName(place)}`),
    takeOff: (drum: number) => change(pads => takeOffPads(pads, drum, padNotes), `Took ${drumName(drum)} off the pads`),
    lay: (drums: readonly number[]) => change(() => layOnPads(drums, padNotes.length), 'Put the drums shown on the pads'),
    asSent: () => change(() => undefined, 'Set the pads back to what they send'),
  };
}

/** The field with the pads of one drum: a list to choose from, and while it is in use a pad can be struck instead. at once: opened for this drum. */
export function PadField({ drum, pads, now, trackId, edits, atOnce }: { drum: number; pads?: Pads; now: PadsNow; trackId: string; edits: SongEdits; atOnce: boolean }) {
  const [waits, setWaits] = useState(false), ref = useRef<HTMLSelectElement>(null);
  const { device } = now, mine = padsOf(pads, drum, device.padNotes), names = mine.map(p => device.padName(p)).join(' '), { put, takeOff } = padEdits(edits, trackId, device);
  useStruckPad(waits, (place, struck) => { padEdits(edits, trackId, struck).put(drum, place); ref.current?.blur(); });
  useEffect(() => {
    if (!atOnce) return;
    // After the menu around it has put the focus on its first button
    const t = requestAnimationFrame(() => { ref.current?.scrollIntoView({ block: 'nearest' }); ref.current?.focus(); });
    return () => cancelAnimationFrame(t);
  }, [atOnce]);
  const list = (also: boolean) => device.padNotes.map((note, place) => {
    const has = drumOfPad(pads, place, note);
    return <option key={place} value={(also ? '+' : '') + place} disabled={has === drum && (also || mine.length === 1)}>{device.padName(place)}: {has === null ? 'silent' : drumName(has)}</option>;
  });
  return (
    <select ref={ref} className={'drumpick-pad' + (waits ? ' waits' : '')} aria-label={`Pad for ${drumName(drum)}`} value=""
      onFocus={() => setWaits(true)} onBlur={() => setWaits(false)}
      onChange={e => {
        const v = e.target.value;
        if (v === 'off') takeOff(drum); else put(drum, Math.abs(Number(v)), v.startsWith('+'));
        // Or a pad struck later, to hear it, would be chosen
        e.target.blur();
      }}>
      <option value="" hidden>{waits && now.there ? 'Strike…' : names || '–'}</option>
      {mine.length ? <><option value="off">No pad</option><optgroup label="Move to">{list(false)}</optgroup><optgroup label="Also on">{list(true)}</optgroup></> : list(false)}
    </select>
  );
}

/** The buttons for all pads, and what is good to know about them now. rows: the drums that have a row. */
export function PadSets({ rows, pads, now, trackId, edits }: { rows: readonly number[]; pads?: Pads; now: PadsNow; trackId: string; edits: SongEdits }) {
  const [teaching, setTeaching] = useState(false);
  const { device } = now, { lay, asSent } = padEdits(edits, trackId, device), count = device.padNotes.length;
  const left = pads ? rows.filter(d => !padsOf(pads, d, device.padNotes).length).sort((a, b) => a - b) : [];
  if (teaching) return <TeachPads onDone={() => setTeaching(false)} />;
  return (
    <>
      <div className="drumpick-sets">
        <button onClick={() => lay(rows)} title={`Puts the drums shown on pads ${device.padName(0)}, ${device.padName(1)} and so on, the lowest first, and silences the pads left over`}>Put these on the pads</button>
        <button disabled={!pads} onClick={asSent} title="Each pad plays the drum whose note it sends, as before you chose any">As the pads send</button>
      </div>
      {now.there && !device.known && (
        <div className="drumpick-sets">
          <button onClick={() => setTeaching(true)} title="For pads that are counted wrongly here, or that do not play the drums: strike them in order, and the app remembers which is which">Teach the pads…</button>
          {device.taught && <button onClick={() => padPlaces.teach(device.port)} title="Counts the pads as most controllers send them again">Forget {device.taught.length === 1 ? 'the pad' : `the ${device.taught.length} pads`} taught</button>}
        </div>
      )}
      <p>
        {now.off ? 'The pads do not play drums now: Pads play the drums is off in Settings → Devices.' : now.launching ? 'The pads start clips now, while Launch shows. They play drums again after that.'
          : now.there ? 'To choose a pad, click its field and strike the pad, or take it from the list.' : 'No controller is connected. Pads are counted from the first.'}
        {!!left.length && ` Without a pad${rows.length > count ? `, as there are ${count}` : ''}: ${left.map(drumName).join(', ')}.`}
      </p>
    </>
  );
}
