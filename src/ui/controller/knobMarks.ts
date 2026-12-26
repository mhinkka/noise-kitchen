// The knobs of the rack that the knobs of the connected controller move, each with the number of its knob there, so that their panels can mark
// them. A store outside React (Observer): the controller's input keeps it, and any panel reads the mark of its own knob.
import { useEffect, useSyncExternalStore } from 'react';
import { knobAt } from '../../core/trackLines';
import type { KnobSpot } from '../../core/controllerKnobs';
import { engineId } from '../../core/song';
import { useControllerDevice } from '../midi';

/** What marks a knob: the number of the controller's knob, from 1, and the controller's name. */
export interface KnobMark { knob: number; device: string }

/** The marks for the first `count` of the spots, by the knob as the engine knows it. trackId: the track whose instrument is on show. */
export function marksOf(spots: readonly (KnobSpot | undefined)[], count: number, device: string, trackId: string): ReadonlyMap<string, KnobMark> {
  return new Map(spots.slice(0, count).flatMap((s, i): [string, KnobMark][] => {
    if (!s) return [];
    const { module, param } = knobAt(s.at, s.module, s.param.id);
    return [[`${engineId(trackId, module)} ${param}`, { knob: i + 1, device }]];
  }));
}

let marks: ReadonlyMap<string, KnobMark> = new Map();
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
const put = (next: ReadonlyMap<string, KnobMark>) => {
  // The same knob keeps its mark, so that only panels whose mark changed are drawn again
  marks = new Map([...next].map(([k, m]) => { const was = marks.get(k); return [k, was?.knob === m.knob && was.device === m.device ? was : m]; }));
  listeners.forEach(cb => cb());
};

/** Keeps the marks for the instrument on show, while a controller with knobs the app knows is connected. */
export function useKeepMarks(spots: readonly (KnobSpot | undefined)[], trackId: string) {
  const device = useControllerDevice(d => d.knobs > 0), count = device?.knobs ?? 0, name = device?.name ?? '';
  useEffect(() => put(marksOf(spots, count, name, trackId)), [spots, count, name, trackId]);
  useEffect(() => () => put(new Map()), []);
}

/** The mark of a knob, named by its module as the engine knows it and its parameter; undefined for one no controller moves by itself. */
export const useKnobMark = (module: string, param: string) => useSyncExternalStore(subscribe, () => marks.get(`${module} ${param}`));
