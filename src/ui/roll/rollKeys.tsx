// The keys at the left of the piano roll: those of the KEYS module, standing upright, each in line with the row of its notes. They play the
// track's instrument, also after a pause, and are recorded like any other playing. Whatever else plays it presses them too: the
// computer keyboard, MIDI, KEYS, and the song.
import { memo, useEffect, useState } from 'react';
import type { Engine } from '../../audio/Engine';
import { TrackPlayer } from '../../audio/trackPlayer';
import { isBlackKey } from '../../core/notes';
import { MAX_PITCH, pitchName, type SongKey } from '../../core/scales';
import { drumName } from '../../core/rollRows';
import type { ShownKit } from '../kit/drumNames';
import { drumTip } from '../drumTip';
import { useKeyLabels } from '../computerKeys';
import { useKeyboardThere } from '../keyboardThere';
import { KeyCap } from '../keyCap';
import { padLine } from '../padLine';
import { usePointerKeys } from '../pointerKeys';
import { soundOn } from '../soundOn';
import { usePressedKeys } from './pressedKeys';

/** How hard the keys are pressed, as those of KEYS are. */
const VELOCITY = 0.8;

/** What a key is: black, or white and reaching halfway beside the black keys next to it, as on a piano. */
function keyClass(pitch: number): string {
  if (isBlackKey(pitch)) return 'rk black';
  return 'rk' + (pitch < MAX_PITCH && isBlackKey(pitch + 1) ? ' above' : '') + (pitch > 0 && isBlackKey(pitch - 1) ? ' below' : '');
}

/** The keys for these pitches, from the top down. named: whether a key has its name on it; song: the key of the song, whose names are used. drums: they are the drums of a kit, by name; kit: what they play; pads: the names of the pads that play them; onMenu: opens the menu of a drum. */
export const RollKeys = memo(function RollKeys({ engine, trackId, pitches, named, song, drums, kit, pads, onMenu }: {
  engine: Engine; trackId: string; pitches: readonly number[]; named(pitch: number, song?: SongKey): boolean; song?: SongKey; drums?: boolean; kit?: ShownKit; pads?: ReadonlyMap<number, string>; onMenu?(drum: number, x: number, y: number): void;
}) {
  // The one under the pointer shows by itself, as an instrument without a keyboard holds no notes
  const [down, setDown] = useState<number | null>(null), pressed = usePressedKeys(engine, trackId);
  const letters = useKeyLabels(trackId), keyboard = useKeyboardThere();
  const [player] = useState(() => new TrackPlayer(engine, 'live'));
  useEffect(() => () => player.allOff(), [player]);
  const key = usePointerKeys({
    press: () => soundOn(engine),
    on: p => { player.on(trackId, p, VELOCITY); setDown(p); },
    off: p => { player.off(p); setDown(null); },
  });
  return (
    <div className="roll-keys" aria-hidden="true">
      {pitches.map(p => <div key={p} data-pitch={p} {...(drums ? drumTip(p, keyboard ? letters.get(p) : undefined, pads?.get(p), kit) : {})} className={(drums ? 'rdrum' : keyClass(p)) + (down === p || pressed(p) ? ' dn' : '')} {...key(p)}
        style={drums ? padLine(p) : undefined}
        onContextMenu={drums && onMenu ? e => { e.preventDefault(); onMenu(p, e.clientX, e.clientY); } : undefined}>
        {drums ? <span>{(kit?.name ?? drumName)(p)}</span> : named(p, song) && pitchName(p, song)}{drums && pads?.has(p) && <kbd className="keycap padcap">{pads.get(p)}</kbd>}<KeyCap letter={letters.get(p)} />
      </div>)}
    </div>
  );
});
