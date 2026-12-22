// Which level of the patch the rack shows: the rack itself, or the inside of a sub-patch. The rack
// edits whatever it shows through change and setPatch, which write each edit back into the whole
// patch, so undo, saving and the audio engine always work on the whole thing.
import { useCallback, useMemo, useState } from 'react';
import { SubPath } from '../core/subPath';
import type { Patch } from '../core/types';
import { useLatest } from './hooks';
import { keptTexts, useLeft } from './viewMemory';

/** The whole patch's history controls that the view writes through (see useHistory). */
interface RootHistory {
  root: Patch;
  setRoot(next: Patch | ((p: Patch) => Patch)): void;
  changeRoot(fn: (p: Patch) => Patch, label: string): void;
}

/** The level the rack shows, and how to edit and move between levels. */
export interface SubView {
  /** The path to the level shown, as far as it still leads (an undo may have removed a sub-patch on it). */
  here: SubPath;
  /** The same, for callbacks that must not be re-created when it changes. */
  hereRef: { readonly current: SubPath };
  /** The patch shown in the rack. */
  patch: Patch;
  /** Changes the shown patch without an undo step: use after begin(). */
  setPatch(next: Patch | ((p: Patch) => Patch)): void;
  /** Records an undo step and changes the shown patch. */
  change(fn: (p: Patch) => Patch, label: string): void;
  /** Goes to another level. */
  go(path: SubPath): void;
  /** Inside the sub-patch's jacks seen from the inside, per module (see SubPath.boundary); empty at the rack. */
  boundary: ReadonlyMap<string, Record<string, string>>;
}

/** Keeps the level the rack shows, over the whole patch's history. */
export function useSubView({ root, setRoot, changeRoot }: RootHistory): SubView {
  const [path, setPath] = useState(() => SubPath.of(keptTexts('inside')));
  const here = useMemo(() => path.validIn(root), [root, path]);
  useLeft('inside', here.ids);
  const hereRef = useLatest(here);
  const patch = useMemo(() => here.in(root) ?? root, [root, here]);
  const setPatch = useCallback((next: Patch | ((p: Patch) => Patch)) =>
    setRoot(r => hereRef.current.update(r, typeof next === 'function' ? next : () => next)), [setRoot, hereRef]);
  const change = useCallback((fn: (p: Patch) => Patch, label: string) => changeRoot(r => hereRef.current.update(r, fn), label), [changeRoot, hereRef]);
  // Panels are redrawn only when their props change, so the boundary map is rebuilt only when the
  // sub-patch's jacks change, not on every knob turn inside it
  const boundaryKey = JSON.stringify([...here.boundary(root)]);
  const boundary = useMemo(() => new Map<string, Record<string, string>>(JSON.parse(boundaryKey)), [boundaryKey]);
  return { here, hereRef, patch, setPatch, change, go: setPath, boundary };
}
