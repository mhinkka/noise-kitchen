// Plays knobs from a hardware MIDI controller: listens for control changes (CC) and moves the knobs
// mapped to them, or maps the next one to a knob waiting to learn. Mounted only while it is needed,
// so the browser asks for MIDI access only once someone uses the feature.
import { useState } from 'react';
import { fromNorm, isToggle, toNorm } from '../core/params';
import { SoftTakeover } from '../core/softTakeover';
import type { MidiMap, Patch } from '../core/types';
import { defOf } from '../core/subpatch';
import { levels, type SubPath } from '../core/subPath';
import { useMidiInput } from './midi';
import { getSettings } from './settings';

/** A knob being taught its controller: module id, parameter id, and the path to the sub-patch it is in ([] for the rack). */
export interface Learn { m: string; p: string; at: SubPath }

/** Listens to every MIDI input while mounted. */
export function MidiMapper({ patchRef, learn, onLearned, onMove, onWait }: {
  /** The whole patch: knobs inside sub-patches play too. */
  patchRef: { current: Patch };
  learn: Learn | null;
  /** The control change that arrived for the knob waiting to learn. */
  onLearned(l: Learn, map: MidiMap): void;
  /** A mapped knob moved: path to its sub-patch ([] for the rack), module, parameter and new value. */
  onMove(at: SubPath, m: string, p: string, v: number): void;
  /** A control was turned that has not met its knob yet: the knob's name, and which way to turn. */
  onWait(knob: string, way: 'up' | 'down'): void;
}) {
  const [takeover] = useState(() => new SoftTakeover());
  /** The knobs whose waiting has been told, so that it is told once. */
  const [told] = useState(() => new Set<string>());
  useMidiInput(d => {
    if (d.length < 3 || (d[0] & 0xf0) !== 0xb0) return;
    const ch = (d[0] & 0x0f) + 1, cc = d[1], val = d[2];
    if (cc >= 120) return; // channel mode messages, such as All Notes Off
    if (learn) { onLearned(learn, { cc, ch }); return; }
    for (const level of levels(patchRef.current)) {
      for (const m of level.patch.modules) {
        if (!m.midi) continue;
        for (const [p, map] of Object.entries(m.midi)) {
          if (map.cc !== cc || map.ch !== ch) continue;
          const pd = defOf(m).params.find(x => x.id === p);
          if (!pd) continue;
          const v = fromNorm(pd, val / 127), id = JSON.stringify([level.path, m.id, p]);
          // A button has nothing to meet
          const way = isToggle(pd) || !getSettings().midiPickup ? 'moves'
            : takeover.move(id, val / 127, toNorm(pd, m.params[p] ?? pd.def), performance.now(), toNorm(pd, v));
          if (way === 'moves') { told.delete(id); onMove(level.path, m.id, p, v); }
          else if (!told.has(id)) { told.add(id); onWait(`${defOf(m).name} ${pd.label}`, way); }
        }
      }
    }
  });
  return null;
}

/** Whether a message is of a control mapped to a knob of the patch. */
export const isMapped = (p: Patch, d: ArrayLike<number>) => (d[0] & 0xf0) === 0xb0
  && levels(p).some(l => l.patch.modules.some(m => m.midi && Object.values(m.midi).some(x => x.cc === d[1] && x.ch === (d[0] & 0x0f) + 1)));

/** Whether any module in the patch, sub-patches included, has a knob mapped to MIDI. */
export const hasMidiMaps = (p: Patch) => levels(p).some(l => l.patch.modules.some(m => m.midi && Object.keys(m.midi).length > 0));
