// What the launcher (audio/launcher.ts) does now, for the components that show it, and presses that count at once.
import { useMemo, useRef, useSyncExternalStore } from 'react';
import type { Engine } from '../../audio/Engine';
import { useLatest } from '../hooks';
import { soundOn } from '../soundOn';

/** What is launched and waits. */
export const useLaunchState = ({ transport: { launcher } }: Engine) => useSyncExternalStore(launcher.subscribe, launcher.state);

/** What was launched since a standstill, to be put into the song, if anything. */
export const usePerformance = ({ transport: { launcher } }: Engine) => useSyncExternalStore(launcher.subscribe, launcher.performance);

/** A press on a scene: starts it, or stops it if it plays. */
export function launchScene(engine: Engine, id: string) {
  soundOn(engine);
  engine.transport.launcher.scene(id);
}

/** The handlers of a button that a mouse presses in time with the music: it acts as it goes down. A finger may be scrolling, so it acts as it is lifted. */
export function usePressNow(fn: () => void) {
  const done = useRef(false), latest = useLatest(fn);
  return useMemo(() => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation(); // not also a press on what the button lies on
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      done.current = true;
      latest.current();
    },
    onClick: (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!done.current) latest.current();
      done.current = false;
    },
    onDoubleClick: (e: React.MouseEvent) => e.stopPropagation(),
  }), [latest]);
}
