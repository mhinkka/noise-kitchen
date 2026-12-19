// Whether this page may use the microphone, as the browser's permission for it stands.
import { useEffect, useState } from 'react';

/**
 * The microphone permission: allowed, blocked, ask (the browser asks on first use), none (the browser
 * has no microphone access at all, for example outside a secure page) or unknown (it will not say).
 */
export type MicPermission = 'allowed' | 'blocked' | 'ask' | 'none' | 'unknown';

const FROM_STATE: Record<PermissionState, MicPermission> = { granted: 'allowed', denied: 'blocked', prompt: 'ask' };

/** How a permission reads in the About dialog. */
export const MIC_TEXT: Record<MicPermission, string> = {
  allowed: 'allowed',
  blocked: 'blocked (allow it in the browser\'s site settings)',
  ask: 'not decided yet: the browser asks when INPUT is first used',
  none: 'not available in this browser or page',
  unknown: 'available; the browser does not say whether it is allowed',
};

/** The microphone permission, kept current: it changes when the person allows or blocks it. */
export function useMicPermission(): MicPermission | null {
  // What can be told at once: no microphone access at all, or no way to ask about it
  const [state, setState] = useState<MicPermission | null>(() =>
    !navigator.mediaDevices?.getUserMedia ? 'none' : !navigator.permissions ? 'unknown' : null);
  useEffect(() => {
    if (state === 'none' || !navigator.permissions) return;
    let status: PermissionStatus | null = null, live = true;
    const read = () => { if (live && status) setState(FROM_STATE[status.state]); };
    // Not every browser can be asked about the microphone (older Firefox and Safari refuse the query)
    navigator.permissions.query({ name: 'microphone' as PermissionName })
      .then(s => { status = s; read(); s.addEventListener('change', read); })
      .catch(() => { if (live) setState('unknown'); });
    return () => { live = false; status?.removeEventListener('change', read); };
    // Asked once; the change event keeps it current
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return state;
}
