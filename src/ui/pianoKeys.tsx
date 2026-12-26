// Two octaves of piano keys lying down, to press on the screen: those of KEYS, and of the editor of wavetables.
import { noteName } from '../core/params';
import { MIDI_C4 } from '../modules/keys';
import { KeyCap } from './keyCap';
import type { KeyHandlers } from './pointerKeys';

const WHITE = [0, 2, 4, 5, 7, 9, 11];
const OCTAVES = 2;
/** From the lowest key to the highest, in semitones. */
export const KEYS_SPAN = OCTAVES * 12;

/** Semitone offsets of the white keys, and of the black keys with the white key they follow. */
function layout() {
  const whites: number[] = [], blacks: [number, number][] = [];
  for (let o = 0; o < OCTAVES; o++) WHITE.forEach(s => whites.push(o * 12 + s));
  whites.push(KEYS_SPAN);
  whites.forEach((s, i) => { if (s < KEYS_SPAN && ![4, 11].includes(s % 12)) blacks.push([s + 1, i]); });
  return { whites, blacks };
}
const { whites: WHITES, blacks: BLACKS } = layout();

/** The keys, from the note `base` up. isDown: whether a key is pressed; letter: the computer key that plays it; handlers: what makes it playable (usePointerKeys); tip: attributes of a tooltip. */
export function PianoKeys({ base, isDown, letter, handlers, tip, children }: {
  base: number; isDown(pitch: number): boolean; letter(pitch: number): string | undefined; handlers(pitch: number): KeyHandlers; tip?: Record<string, string>; children?: React.ReactNode;
}) {
  return (
    <div className="kb" role="group" aria-label="Keyboard" {...tip}>
      {WHITES.map(s => (
        <div key={s} className={'wk' + (isDown(base + s) ? ' dn' : '')} {...handlers(base + s)}>
          <KeyCap letter={letter(base + s)} />{s % 12 === 0 && <b>{noteName(base + s - MIDI_C4)}</b>}
        </div>
      ))}
      {BLACKS.map(([s, i]) => (
        <div key={s} className={'bk' + (isDown(base + s) ? ' dn' : '')} style={{ left: `calc(${((i + 1) / WHITES.length) * 100}% - 3.4%)` }} {...handlers(base + s)}>
          <KeyCap letter={letter(base + s)} />
        </div>
      ))}
      {children}
    </div>
  );
}
