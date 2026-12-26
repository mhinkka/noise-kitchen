// The one place where the user's hand changes a knob, whether on a panel, by MIDI learn or by a known controller. A knob turned while knobs
// are recorded goes to the recorder, which writes its line; any other gets the value as its own, and leaves the line it follows.
import { useMemo, useRef } from 'react';
import type { Engine } from '../audio/Engine';
import { setKnob } from '../core/scenes';
import { engineId, type Track } from '../core/song';
import { defOf } from '../core/subpatch';
import type { SubPath } from '../core/subPath';
import { knobAt } from '../core/trackLines';
import type { Patch } from '../core/types';
import { changedKnob } from '../core/undoLabels';
import { turnedKnobs, type Turned } from './turnedKnobs';

/** A pause this long between the messages of a controller starts a new undo step, in ms. */
const GESTURE = 1000;

/** What a hand can do to the knobs of the instrument shown. at: the path to the patch a knob is in. */
export interface KnobTurns {
  /** A new movement starts: the first change it makes to a knob's own value is an undo step. */
  touch(): void;
  /** Gives a knob a value. */
  turn(at: SubPath, mid: string, param: string, v: number): void;
  /** The hand takes hold of a knob on screen, or lets it go. */
  grab(at: SubPath, mid: string, param: string, held: boolean): void;
  /** A controller, which does not say when a movement starts or ends, gives a knob a value. */
  midi(at: SubPath, mid: string, param: string, v: number): void;
  /** A controller was turned for a knob that it has yet to meet: the knob is lit, and stays where it is. */
  waits(at: SubPath, mid: string, param: string): void;
  /** The value heard now: where a line or a recording holds the knob, or else its own. */
  heard(at: SubPath, mid: string, param: string): number;
  /** Changes a knob's own value and takes it off its line, without recording it or making an undo step: for the panels' own buttons. */
  set(at: SubPath, mid: string, param: string, v: number): void;
}

/** See KnobTurns. rootRef and trackRef: the shown instrument and its track; begin: records an undo step. */
export function useKnobTurns({ engine, rootRef, trackRef, begin, setRoot }: {
  engine: Engine; rootRef: { readonly current: Patch }; trackRef: { readonly current: Track };
  begin(label: string): void; setRoot(fn: (p: Patch) => Patch): void;
}): KnobTurns {
  const fresh = useRef(true), moved = useRef(0);
  return useMemo(() => {
    /** The knob as the engine knows it, with its definition and the value heard. */
    const find = (at: SubPath, mid: string, param: string) => {
      const m = at.in(rootRef.current)?.modules.find(x => x.id === mid), pd = m && defOf(m).params.find(x => x.id === param);
      if (!m || !pd) return undefined;
      const place = knobAt(at, m, param), id = engineId(trackRef.current.id, place.module);
      return { id, param: place.param, pd, heard: engine.automation.heard(id, place.param) ?? m.params[param] ?? pd.def };
    };
    const set: KnobTurns['set'] = (at, mid, param, v) => {
      const k = find(at, mid, param);
      if (k) engine.automation.take(k.id, k.param);
      setRoot(r => at.update(r, p => setKnob(p, mid, param, v))); // a SCENES module's own knobs also move the knobs it stores
    };
    const turn: KnobTurns['turn'] = (at, mid, param, v) => {
      const k = find(at, mid, param);
      if (k && engine.knobs.turn(k.id, k.param, k.pd, k.heard, v)) return;
      if (fresh.current) {
        const m = at.in(rootRef.current)?.modules.find(x => x.id === mid);
        begin(m ? changedKnob(m, param) : 'Changed a knob');
      }
      fresh.current = false;
      set(at, mid, param, v);
    };
    const light = (at: SubPath, mid: string, param: string, how: Turned) => {
      const k = find(at, mid, param);
      if (k) turnedKnobs.touch(k.id, k.param, how);
    };
    const touch = () => { fresh.current = true; };
    return {
      touch, turn, set,
      grab: (at, mid, param, held) => {
        const k = find(at, mid, param);
        if (k) engine.knobs.grab(k.id, k.param, held);
      },
      midi: (at, mid, param, v) => {
        const now = performance.now();
        if (now - moved.current > GESTURE) touch();
        moved.current = now;
        light(at, mid, param, 'moves');
        turn(at, mid, param, v);
      },
      waits: (at, mid, param) => light(at, mid, param, 'waits'),
      heard: (at, mid, param) => find(at, mid, param)?.heard ?? 0,
    };
  }, [engine, rootRef, trackRef, begin, setRoot]);
}
