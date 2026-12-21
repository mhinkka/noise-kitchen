// A short offer in the corner, the first time a MIDI device is noticed: to start a song with it, or to see what its controls do.
import { useEffect, useReducer, useState } from 'react';
import { usePlayedDevice } from '../midi';
import { SeenDevices } from './seenDevices';

/** covered: whether the Welcome dialog is open, which makes the same offer. onStart opens the quick start, onGuide the panel of its controls. */
export function DeviceOffer({ covered, onStart, onGuide }: { covered: boolean; onStart(): void; onGuide(): void }) {
  const name = usePlayedDevice()?.name;
  const [seen] = useState(() => new SeenDevices());
  const [, again] = useReducer((n: number) => n + 1, 0);
  useEffect(() => { if (covered && name) seen.add(name); }, [covered, name, seen]);
  if (!name || covered || seen.has(name)) return null;
  const then = (run?: () => void) => () => { seen.add(name); again(); run?.(); };
  return (
    <div className="cdev-offer" role="status">
      <button className="close" aria-label="Close" onClick={then()}>×</button>
      <b>{name} is connected</b>
      <p>Its keys play the instrument you see. Start a new song set up for it, or keep yours and see what each control does.</p>
      <div>
        <button className="primary" onClick={then(onStart)}>Start a new song</button>
        <button onClick={then(onGuide)}>Show its controls</button>
      </div>
    </div>
  );
}
