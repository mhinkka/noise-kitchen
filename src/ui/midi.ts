// The app's MIDI inputs, and the hooks that KEYS, MIDI-CV and others play from them with. Access is asked for once per page.
import { useEffect, useSyncExternalStore } from 'react';
import type { MidiDevice } from '../core/midiDevices';
import { useLatest } from './hooks';
import { MidiPorts, type MidiListener, type MidiStatus } from './midiPorts';
import { padPlaces } from './padPlaces';
import { getSettings, subscribeSettings } from './settings';

const nav = globalThis.navigator as Navigator & { requestMIDIAccess?: (options: MIDIOptions) => Promise<MIDIAccess> };

/** The MIDI inputs of this browser. */
export const midiPorts = new MidiPorts({
  request: nav?.requestMIDIAccess && (full => nav.requestMIDIAccess!({ sysex: full })),
  // A browser that will not say is taken as one that would ask
  allowed: async full => { try { return (await nav.permissions.query({ name: 'midi', sysex: full } as unknown as PermissionDescriptor)).state === 'granted'; } catch { return false; } },
  wantsFull: () => getSettings().midiShow,
  choices: () => ({ ins: getSettings().midiIn, outs: getSettings().midiOut }),
  taught: port => padPlaces.of(port),
  onChoices: cb => { subscribeSettings(cb); padPlaces.subscribe(cb); },
});

/** Whether this browser offers Web MIDI at all. */
export const midiSupported = () => midiPorts.status().state !== 'none';

/** The state of MIDI and its ports, kept current. */
export const useMidiStatus = () => useSyncExternalStore(midiPorts.subscribe, midiPorts.status);

/** The first device played from that passes a test, such as one with knobs the app knows, or undefined. */
export const useControllerDevice = (test: (d: MidiDevice) => boolean) => useMidiStatus().ports.find(p => p.on && test(p.device))?.device;

/** The device the user plays from: one the app knows, or else the first that is on. */
export function usePlayedDevice(): MidiDevice | undefined {
  const on = useMidiStatus().ports.filter(p => p.on);
  return (on.find(p => p.device.known) ?? on[0])?.device;
}

/** The inputs in a line, for a panel. */
function statusLine({ state, ports }: MidiStatus) {
  if (state === 'none') return 'MIDI: not supported here';
  if (state === 'refused') return 'MIDI: not available';
  if (state !== 'open') return 'MIDI: checking…';
  const on = ports.filter(p => p.on);
  return on.length ? `MIDI: ${on.map(p => p.device.name).join(', ')}` : ports.length ? 'MIDI: switched off in Settings' : 'MIDI: no devices';
}

/** Calls onMessage with every channel message from the MIDI inputs that are on. ask: whether the browser may ask for access; without it, only access allowed before is used. Returns a status line naming the inputs. */
export function useMidiInput(onMessage: MidiListener, ask = true) {
  const latest = useLatest(onMessage);
  useEffect(() => midiPorts.listen((d, device) => latest.current(d, device), ask), [latest, ask]);
  return statusLine(useMidiStatus());
}
