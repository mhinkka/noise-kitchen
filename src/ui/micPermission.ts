// The microphone for the UI: whether it can be used and why not (audio/micAccess.ts), as a hook, and how its permission reads.
import { useSyncExternalStore } from 'react';
import { micAccess, type MicPermission } from '../audio/micAccess';

/** How a permission reads in the About dialog. */
export const MIC_TEXT: Record<MicPermission, string> = {
  allowed: 'allowed',
  blocked: 'blocked',
  ask: 'not decided yet: the browser asks when it is first used',
  none: 'not available in this browser or page',
  unknown: 'available; the browser does not say whether it is allowed',
};

/** What is known of the microphone, kept current. */
export const useMicStatus = () => useSyncExternalStore(micAccess.subscribe, micAccess.status);

/** Why the microphone cannot be used, for the tooltip of what needs it, or null where it can. */
export const useMicTrouble = () => useMicStatus().trouble;
