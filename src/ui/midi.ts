// Web MIDI input shared by KEYS and MIDI-CV. Access is requested once per page; each user listens
// with its own listener, so several modules can play from the same keyboard.
import { useEffect, useState } from 'react';
import { useLatest } from './hooks';

type MidiNavigator = Navigator & { requestMIDIAccess?: () => Promise<MIDIAccess> };

let access: Promise<MIDIAccess | null> | null = null;
function midiAccess() {
  const nav = navigator as MidiNavigator;
  if (!nav.requestMIDIAccess) return Promise.resolve(null);
  access ??= nav.requestMIDIAccess().catch(() => null);
  return access;
}

/** Whether this browser offers Web MIDI at all. */
export const midiSupported = () => !!(navigator as MidiNavigator).requestMIDIAccess;

/**
 * Calls onMessage with every message from every connected MIDI input (bytes, and the channel 1–16 for
 * channel messages). Returns a status line naming the inputs.
 */
export function useMidiInput(onMessage: (data: Uint8Array) => void) {
  const [status, setStatus] = useState(() => (midiSupported() ? 'MIDI: checking…' : 'MIDI: not supported here'));
  const latest = useLatest(onMessage);
  useEffect(() => {
    let acc: MIDIAccess | null = null, gone = false;
    const bound = new Set<MIDIInput>();
    const msg = (e: Event) => { const d = (e as MIDIMessageEvent).data; if (d) latest.current(d); };
    const bind = () => {
      if (!acc || gone) return;
      const names: string[] = [];
      acc.inputs.forEach(i => {
        if (!bound.has(i)) { i.addEventListener('midimessage', msg); bound.add(i); }
        if (i.state !== 'disconnected') names.push(i.name || 'MIDI input');
      });
      setStatus(names.length ? `MIDI: ${names.join(', ')}` : 'MIDI: no devices');
    };
    midiAccess().then(a => {
      if (gone) return;
      if (!a) { if (midiSupported()) setStatus('MIDI: not available'); return; }
      acc = a;
      a.addEventListener('statechange', bind);
      bind();
    });
    return () => {
      gone = true;
      acc?.removeEventListener('statechange', bind);
      bound.forEach(i => i.removeEventListener('midimessage', msg));
    };
  }, [latest]);
  return status;
}
