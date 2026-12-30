// Teaching the app the pads of a controller it does not know: the user strikes them in order. In the panel of the drum editor.
import { useEffect, useState } from 'react';
import { isNoteOff, isNoteOn } from '../../core/midiMessage';
import { withStruckPad, type TaughtPad } from '../../core/midiDevices/taughtPads';
import { midiPorts } from '../midi';
import { padPlaces } from '../padPlaces';

/** The channel pads usually have to themselves. */
const DRUMS = 10;

/** What was struck so far, and on which device: that of the first strike. */
interface Taught { port: string; name: string; pads: readonly TaughtPad[] }

/** Follows the strikes until it is done. While it shows, the notes of such devices play nothing. */
export function TeachPads({ onDone }: { onDone(): void }) {
  const [taught, setTaught] = useState<Taught | null>(null), count = taught?.pads.length ?? 0;
  useEffect(() => midiPorts.claim((d, device) => {
    if (device.known || !(isNoteOn(d) || isNoteOff(d))) return false;
    if (isNoteOn(d)) setTaught(t => {
      if (t && t.port !== device.port) return t;
      const pads = withStruckPad(t?.pads ?? [], d);
      return pads === t?.pads ? t : { port: device.port, name: device.name, pads };
    });
    return true;
  }, true), []);
  return (
    <div className="drumpick-teach">
      <p role="status"><b>{count ? `${count} ${count === 1 ? 'pad' : 'pads'} of ${taught!.name}.` : 'Strike the first pad of your controller,'}</b> {count ? `Strike pad ${count + 1}, or press Done after the last one.` : 'then the others in the order you want them counted.'}</p>
      {taught?.pads.some(p => p.ch !== DRUMS) && <p>They do not send on channel {DRUMS}, the usual one for drums. Keys that send the same notes on the same channel will play the drums too.</p>}
      <div className="drumpick-sets">
        <button disabled={!count} onClick={() => { padPlaces.teach(taught!.port, taught!.pads); onDone(); }}>Done</button>
        <button disabled={!count} onClick={() => setTaught(null)}>Start again</button>
        <button onClick={onDone}>Cancel</button>
      </div>
    </div>
  );
}
