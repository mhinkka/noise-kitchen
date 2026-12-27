// The part of the drums panel about new drum kits: whether they start with the layout of this one. It is kept in the settings of this browser, and no
// change of the song, so no undo step.
import { sameLayout } from '../../core/drumLayout';
import type { DrumLayout } from '../../core/types';
import { setSettings, useSettings } from '../settings';

/** The two buttons, and what new kits start with now. layout: what is chosen in this kit. */
export function NewKits({ layout }: { layout?: DrumLayout }) {
  const { newDrums } = useSettings(), same = !!layout && sameLayout(layout, newDrums);
  if (!layout && !newDrums) return null;
  return (
    <>
      <div className="drumpick-sets">
        <button disabled={!layout || same} onClick={() => setSettings({ newDrums: layout })}
          title="Every drum kit you add from now on, that has no choice of its own, starts with these rows and pads">New kits like this</button>
        {newDrums && <button onClick={() => setSettings({ newDrums: undefined })} title="Drum kits you add from now on start with the usual rows, and the pads play what they send">New kits as usual</button>}
      </div>
      {newDrums && <p>{same ? 'New drum kits start like this one.' : 'New drum kits start with another layout, chosen in another kit or in Settings.'}</p>}
    </>
  );
}
