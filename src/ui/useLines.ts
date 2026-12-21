// What the rack and the tracks view share about automated knobs: starting and removing the line of a knob from its panel, or of the volume or
// pan of a track or the master volume from its slider, which tracks have the rows of their lines open, and which of those rows are folded. Those two
// are kept in the settings, so that the tracks view looks the same after a reload.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Engine } from '../audio/Engine';
import { withLine } from '../core/automation';
import { MASTER, mixLineOf, mixValue } from '../core/mixLines';
import type { Song, Track } from '../core/song';
import type { SubPath } from '../core/subPath';
import { gridOf, snapTo } from '../core/timeline';
import { knobAt, knobKey, putLine, trackLines, type KnobPlace } from '../core/trackLines';
import type { Patch } from '../core/types';
import { getSettings, keptIds, setSettings } from './settings';
import { showView } from './splitView';
import { knobOn } from '../core/undoLabels';

/** Which tracks show the rows of their lines, and which rows are folded to a thin strip. */
export interface OpenLines {
  tracks: ReadonlySet<string>;
  /** Whether the row of a knob's line (see knobKey) is folded; trackId '' for the master volume. */
  folded(trackId: string, knob: string): boolean;
  /** Folds the rows of these knobs of a track, or opens them again. */
  fold(trackId: string, knobs: readonly string[], on: boolean): void;
  /** The line to bring into view, once: a track and a knob (see knobKey). Another object asks again. */
  at: { trackId: string; knob: string } | null;
  toggle(trackId: string): void;
  /** Gives a knob of the mix a line, as Lines.automate does for a knob of the patch shown: a track's volume or pan (MIX), or the master volume (MASTER, whatever the track). */
  automateMix(trackId: string, place: KnobPlace): void;
  removeMixLine(trackId: string, place: KnobPlace): void;
}

/** The lines of the shown track's knobs, for the panels, and the open rows. */
export interface Lines {
  open: OpenLines;
  /** Gives a knob of the patch shown a line if it has none, with one point at the playhead, and shows it in the tracks view. */
  automate(mid: string, param: string): void;
  /** Takes the line of a knob of the patch shown away. */
  removeLine(mid: string, param: string): void;
}

/** See Lines. rootRef, trackRef and hereRef: the shown instrument, its track, and the path to the patch shown. */
export function useLines({ engine, songRef, rootRef, trackRef, hereRef, beatsPerBar, change, changeSong, flash }: {
  engine: Engine; songRef: { readonly current: Song }; rootRef: { readonly current: Patch }; trackRef: { readonly current: Track }; hereRef: { readonly current: SubPath }; beatsPerBar: number;
  /** Records an undo step and changes the patch shown. */
  change(fn: (p: Patch) => Patch, label: string): void;
  /** Records an undo step and changes the song. */
  changeSong(fn: (s: Song) => Song, label: string): void;
  flash(text: string): void;
}): Lines {
  const [tracks, setTracks] = useState<ReadonlySet<string>>(() => new Set(getSettings().lineTracks));
  const [at, setAt] = useState<OpenLines['at']>(null);
  const toggle = useCallback((id: string) => setTracks(open => {
    const next = new Set(open);
    if (!next.delete(id)) next.add(id);
    return next;
  }), []);
  // The folded rows, by track and knob. Like the open tracks, a matter of the view: not part of the song or its undo history
  const [folds, setFolds] = useState<ReadonlySet<string>>(() => new Set(getSettings().lineFolds));
  useEffect(() => { setSettings({ lineTracks: keptIds([...tracks]), lineFolds: keptIds([...folds]) }); }, [tracks, folds]);
  const folded = useCallback((trackId: string, knob: string) => folds.has(foldKey(trackId, knob)), [folds]);
  const fold = useCallback((trackId: string, knobs: readonly string[], on: boolean) => setFolds(old => {
    const next = new Set(old);
    for (const k of knobs) { if (on) next.add(foldKey(trackId, k)); else next.delete(foldKey(trackId, k)); }
    return next;
  }), []);

  /** The playhead, on the grid of the tracks view: where a new line's first point goes. */
  const playhead = useCallback(() => snapTo(engine.transport.position(), gridOf(getSettings().timelineSnap, beatsPerBar)), [engine, beatsPerBar]);

  /** Shows the rows of a track's lines in the tracks view, and brings one into view. */
  const reveal = useCallback((trackId: string, knob: string) => {
    if (getSettings().view === 'instrument') showView('split');
    if (trackId) setTracks(open => new Set(open).add(trackId));
    fold(trackId, [knob], false);
    setAt({ trackId, knob });
  }, [fold]);

  /** Where a knob is, as the engine knows its instrument. */
  const placeOf = useCallback((path: SubPath, mid: string, param: string) => {
    const m = path.in(rootRef.current)?.modules.find(x => x.id === mid);
    return m && knobAt(path, m, param);
  }, [rootRef]);

  const automate = useCallback((mid: string, param: string) => {
    const place = placeOf(hereRef.current, mid, param), trackId = trackRef.current.id;
    if (!place) return;
    const knob = knobKey(place);
    if (!trackLines(rootRef.current).some(l => knobKey(l) === knob)) {
      // The knob inside has its own value, which a sub-patch's knob goes before
      const m = hereRef.current.in(rootRef.current)!.modules.find(x => x.id === mid)!, value = m.params[param];
      if (value === undefined) return;
      change(p => withLine(p, mid, param, [[playhead(), value]]), `Gave a line to ${knobOn(m, param)}`);
      flash('The knob follows a line now. Click the line in the tracks view to add points, and drag them.');
    }
    reveal(trackId, knob);
  }, [rootRef, trackRef, hereRef, placeOf, change, flash, playhead, reveal]);

  const automateMix = useCallback((trackId: string, place: KnobPlace) => {
    const s = songRef.current, own = mixValue(s, trackId, place);
    if (own === undefined) return;
    if (!mixLineOf(s, trackId, place)) {
      const point: [number, number] = [playhead(), own];
      changeSong(x => putLine(x, trackId, place, [point]), place.module === MASTER ? 'Gave the master volume a line' : 'Gave a slider a line');
      flash(place.module === MASTER ? 'The master volume follows a line now, below the tracks. Click it to add points, and drag them.'
        : 'The slider follows a line now. Click the line under the track to add points, and drag them.');
    }
    reveal(trackId, knobKey(place));
  }, [songRef, changeSong, flash, playhead, reveal]);

  const removeMixLine = useCallback((trackId: string, place: KnobPlace) => {
    changeSong(s => putLine(s, trackId, place, []), place.module === MASTER ? 'Removed the line of the master volume' : 'Removed the line of a slider');
    flash('Removed the line. The slider keeps its own value. Undo brings the line back.');
  }, [changeSong, flash]);

  const removeLine = useCallback((mid: string, param: string) => {
    change(p => withLine(p, mid, param, []), 'Removed the line of a knob');
    flash('Removed the line. The knob keeps its own value. Undo brings the line back.');
  }, [change, flash]);

  const open = useMemo(() => ({ tracks, folded, fold, at, toggle, automateMix, removeMixLine }), [tracks, folded, fold, at, toggle, automateMix, removeMixLine]);
  return { open, automate, removeLine };
}

/** One folded row: its track and knob, apart by a character that neither has. */
const foldKey = (trackId: string, knob: string) => `${trackId}\n${knob}`;
