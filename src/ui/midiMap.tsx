// Plays knobs from a hardware MIDI controller: listens for control changes (CC) and moves the knobs
// mapped to them, or maps the next one to a knob waiting to learn. Mounted only while it is needed,
// so the browser asks for MIDI access only once someone uses the feature.
import { fromNorm } from '../core/params';
import type { MidiMap, Patch } from '../core/types';
import { getDef } from '../modules';
import { useMidiInput } from './midi';

/** A knob being taught its controller: module id and parameter id. */
export interface Learn { m: string; p: string }

/** Listens to every MIDI input while mounted. */
export function MidiMapper({ patchRef, learn, onLearned, onMove }: {
  patchRef: { current: Patch };
  learn: Learn | null;
  /** The control change that arrived for the knob waiting to learn. */
  onLearned(l: Learn, map: MidiMap): void;
  /** A mapped knob moved: module, parameter and new value. */
  onMove(m: string, p: string, v: number): void;
}) {
  useMidiInput(d => {
    if (d.length < 3 || (d[0] & 0xf0) !== 0xb0) return;
    const ch = (d[0] & 0x0f) + 1, cc = d[1], val = d[2];
    if (cc >= 120) return; // channel mode messages, such as All Notes Off
    if (learn) { onLearned(learn, { cc, ch }); return; }
    for (const m of patchRef.current.modules) {
      if (!m.midi) continue;
      for (const [p, map] of Object.entries(m.midi)) {
        if (map.cc !== cc || map.ch !== ch) continue;
        const pd = getDef(m.type).params.find(x => x.id === p);
        if (pd) onMove(m.id, p, fromNorm(pd, val / 127));
      }
    }
  });
  return null;
}

/** Whether any module in the patch has a knob mapped to MIDI. */
export const hasMidiMaps = (p: Patch) => p.modules.some(m => m.midi && Object.keys(m.midi).length > 0);
