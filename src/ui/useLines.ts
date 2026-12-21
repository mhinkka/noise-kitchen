// What the rack and the tracks view share about automated knobs: starting and removing the line of a knob from its panel, telling the
// engine that the user turned one, and which tracks have the rows of their lines open.
import { useCallback, useMemo, useState } from 'react';
import type { Engine } from '../audio/Engine';
import { withLine } from '../core/automation';
import { engineId, type Track } from '../core/song';
import type { SubPath } from '../core/subPath';
import { gridOf, snapTo } from '../core/timeline';
import { knobKey, knobPlace, trackLines } from '../core/trackLines';
import type { Patch } from '../core/types';
import { getSettings } from './settings';
import { showView } from './splitView';

/** Which tracks show the rows of their lines. */
export interface OpenLines {
  tracks: ReadonlySet<string>;
  /** The line to bring into view, once: a track and a knob (see knobKey). Another object asks again. */
  at: { trackId: string; knob: string } | null;
  toggle(trackId: string): void;
}

/** The lines of the shown track's knobs, for the panels, and the open rows. */
export interface Lines {
  open: OpenLines;
  /** Gives a knob of the patch shown a line if it has none, with one point at the playhead, and shows it in the tracks view. */
  automate(mid: string, param: string): void;
  /** Takes the line of a knob of the patch shown away. */
  removeLine(mid: string, param: string): void;
  /** The user is turning a knob, on screen or on a controller: it leaves the line it follows. at: the path to its patch. */
  turning(at: SubPath, mid: string, param: string): void;
}

/** See Lines. rootRef, trackRef and hereRef: the shown instrument, its track, and the path to the patch shown. */
export function useLines({ engine, rootRef, trackRef, hereRef, beatsPerBar, change, flash }: {
  engine: Engine; rootRef: { readonly current: Patch }; trackRef: { readonly current: Track }; hereRef: { readonly current: SubPath }; beatsPerBar: number;
  /** Records an undo step and changes the patch shown. */
  change(fn: (p: Patch) => Patch): void;
  flash(text: string): void;
}): Lines {
  const [tracks, setTracks] = useState<ReadonlySet<string>>(new Set());
  const [at, setAt] = useState<OpenLines['at']>(null);
  const toggle = useCallback((id: string) => setTracks(open => {
    const next = new Set(open);
    if (!next.delete(id)) next.add(id);
    return next;
  }), []);

  /** Where a knob is, as the engine knows its instrument. */
  const placeOf = useCallback((path: SubPath, mid: string, param: string) => {
    const m = path.in(rootRef.current)?.modules.find(x => x.id === mid), k = m && knobPlace(m, param);
    return k && { module: path.prefix + k.module, param: k.param };
  }, [rootRef]);

  const automate = useCallback((mid: string, param: string) => {
    const place = placeOf(hereRef.current, mid, param), trackId = trackRef.current.id;
    if (!place) return;
    const knob = knobKey(place);
    if (!trackLines(rootRef.current).some(l => knobKey(l) === knob)) {
      // The knob inside has its own value, which a sub-patch's knob goes before
      const m = hereRef.current.in(rootRef.current)!.modules.find(x => x.id === mid)!, value = m.params[param];
      if (value === undefined) return;
      const beat = snapTo(engine.transport.position(), gridOf(getSettings().timelineSnap, beatsPerBar));
      change(p => withLine(p, mid, param, [[beat, value]]));
      flash('The knob follows a line now. Click the line in the tracks view to add points, and drag them.');
    }
    if (getSettings().view === 'instrument') showView('split');
    setTracks(open => new Set(open).add(trackId));
    setAt({ trackId, knob });
  }, [engine, rootRef, trackRef, hereRef, placeOf, beatsPerBar, change, flash]);

  const removeLine = useCallback((mid: string, param: string) => {
    change(p => withLine(p, mid, param, []));
    flash('Removed the line. The knob keeps its own value. Undo brings the line back.');
  }, [change, flash]);

  const turning = useCallback((path: SubPath, mid: string, param: string) => {
    const place = placeOf(path, mid, param);
    if (place) engine.automation.take(engineId(trackRef.current.id, place.module), place.param);
  }, [engine, trackRef, placeOf]);

  const open = useMemo(() => ({ tracks, at, toggle }), [tracks, at, toggle]);
  return { open, automate, removeLine, turning };
}
