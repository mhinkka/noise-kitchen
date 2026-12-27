// The MIDI part of Settings: the connected devices and which are listened to, how pads and controls behave, and a monitor
// that shows what the devices send, to see whether a controller is heard and what its controls are called.
import { useEffect, useRef, useState } from 'react';
import { isAppleTouch } from '../audio/device';
import { describeMidi } from '../core/midiMessage';
import { midiPorts, useMidiStatus } from './midi';
import type { MidiPort, MidiState } from './midiPorts';
import { Choice, Toggle } from './settingRows';
import { setSettings, useSettings, type Settings } from './settings';

/** What is said when there are no ports to show. */
const TEXT: Record<MidiState, string> = {
  none: isAppleTouch()
    ? 'This browser has no MIDI: on an iPad or iPhone, neither Safari, Chrome nor Firefox has it. Everything else works here. To play from a MIDI device, open Noise Kitchen in the app MIDIWeb Browser from the App Store. Songs you made here are not there, so take them along with a backup.'
    : 'This browser has no MIDI. Chrome, Edge and Firefox have it on a computer.',
  idle: 'The browser asks you to allow MIDI when you connect.',
  asking: 'Waiting for your answer to the browser’s question…',
  refused: 'The browser does not let this page use MIDI. Allow it in the browser’s settings for this site, then try again.',
  open: 'No MIDI devices found. Plug one in: it shows up here by itself.',
};
/** What the faders can move. */
const FADERS: { id: Settings['faders']; label: string }[] = [{ id: 'tracks', label: 'Four tracks' }, { id: 'shown', label: 'This track and the master volume' }];
/** How many messages the monitor keeps, and for how long a port's light stays on, in ms. */
const KEPT = 8, LIT = 150;

/** One port the song's tempo can be sent to. */
function OutRow({ port: { device, on } }: { port: MidiPort }) {
  const { midiOut } = useSettings();
  return (
    <label className="midi-port">
      <input type="checkbox" checked={on} onChange={e => setSettings({ midiOut: { ...midiOut, [device.port]: e.target.checked } })} />
      <b>{device.port}</b>
    </label>
  );
}

/** One port with its switch. It lights up while the device sends something. */
function PortRow({ port }: { port: MidiPort }) {
  const { midiIn } = useSettings();
  const light = useRef<HTMLElement>(null);
  useEffect(() => {
    let timer = 0;
    const stop = midiPorts.monitor((_, p) => {
      if (p.id !== port.id) return;
      light.current?.classList.add('on');
      clearTimeout(timer);
      timer = window.setTimeout(() => light.current?.classList.remove('on'), LIT);
    });
    return () => { stop(); clearTimeout(timer); };
  }, [port.id]);
  const { device } = port;
  return (
    <label className="midi-port">
      <input type="checkbox" checked={port.on} onChange={e => setSettings({ midiIn: { ...midiIn, [device.port]: e.target.checked } })} />
      <i ref={light} className="midi-light" aria-hidden="true" />
      <b>{device.port}</b>
      {!device.listens && <small>Not for playing: usually left off</small>}
    </label>
  );
}

/** The latest messages, newest first. */
function Monitor() {
  const [seen, setSeen] = useState<{ n: number; text: string }[]>([]);
  useEffect(() => {
    let n = 0;
    return midiPorts.monitor((d, { device, on }) => {
      const control = device.controlName(d), text = `${control ? `${control}: ` : ''}${describeMidi(d)}${on ? '' : ' (port is off)'}`;
      const message = { n: n++, text };
      setSeen(s => [message, ...s].slice(0, KEPT));
    });
  }, []);
  return seen.length
    ? <ol className="midi-monitor">{seen.map(m => <li key={m.n}>{m.text}</li>)}</ol>
    : <p className="empty">Press a key or turn a knob on the device.</p>;
}

/** The switch for writing on a controller's display and pads, which asks the browser for its permission. */
function ShowRow() {
  const { midiShow } = useSettings(), { full } = useMidiStatus();
  const [refused, setRefused] = useState(false);
  const change = async (on: boolean) => {
    setRefused(false);
    if (on && !await midiPorts.openFull()) { setRefused(true); return; }
    setSettings({ midiShow: on });
  };
  return <>
    <Toggle label="Show what happens on the controller" value={midiShow && full} onChange={on => void change(on)}
      help="Its display names the track, the knob or fader you move with its value, and the drum of a pad you strike. Its pads take the colours of the drums they play, and flash as the song plays them. The browser asks for permission to control the device. The pads keep their colours when you switch this off, until you unplug the device." />
    {midiShow && !full && !refused && <p className="empty">You have switched this on, but the browser has yet to allow it on this visit. Switch it on again, and answer its question.</p>}
    {refused && <p className="empty">The browser did not allow it. Allow control of MIDI devices in its settings for this site, then try again.</p>}
  </>;
}

/** Everything about MIDI in the Settings dialog. */
export function MidiSettings() {
  const { state, ports, outs } = useMidiStatus();
  const known = ports.filter(p => p.on).map(p => p.device);
  const { padDrums, midiPickup, faders, controllerBar, controllerGuide } = useSettings();
  const [monitor, setMonitor] = useState(false);
  useEffect(() => { void midiPorts.openIfAllowed(); }, []);
  return <>
    <fieldset className="set-row">
      <legend>MIDI devices</legend>
      {ports.length
        ? <><p className="empty">Tick the ones to play from. A light shows that something arrives.</p>{ports.map(p => <PortRow key={p.id} port={p} />)}</>
        : <p className="empty">{TEXT[state]}</p>}
      {(state === 'idle' || state === 'refused') && <button onClick={() => void midiPorts.open(true)}>{state === 'idle' ? 'Connect MIDI devices' : 'Try again'}</button>}
      {ports.length > 0 && (
        <details className="midi-details" onToggle={e => setMonitor(e.currentTarget.open)}>
          <summary>MIDI monitor</summary>
          {monitor && <Monitor />}
        </details>
      )}
    </fieldset>
    {outs.length > 0 && (
      <fieldset className="set-row">
        <legend>Send the tempo to</legend>
        <p className="empty">MIDI clock keeps an arpeggiator or a sequencer in the device in time with the song. The device may have to be told to follow it: look for Sync or Clock in its settings.</p>
        {outs.map(p => <OutRow key={p.id} port={p} />)}
      </fieldset>
    )}
    {known.length > 0 && (
      <Toggle label="Show what each control does" value={controllerGuide} onChange={v => setSettings({ controllerGuide: v })}
        help="A panel beside the rack that explains the controls of your MIDI device, and ticks each one when the app hears it." />
    )}
    {known.some(d => d.faders > 0) && (
      <Choice label="Faders move" value={faders} options={FADERS} onChange={v => setSettings({ faders: v })}
        help="Four tracks: the volumes of tracks 1 to 4, or of 5 to 8 while one of those is shown, and so on. This track: the first fader its volume, the second its pan, and the last the master volume." />
    )}
    {known.some(d => d.knobs > 0) && (
      <Toggle label="Show what the controller’s knobs move" value={controllerBar} onChange={v => setSettings({ controllerBar: v })}
        help="A bar over the rack, with each knob of the controller and what it moves in the instrument shown. To choose for yourself, right-click a knob on screen, or hold it." />
    )}
    {outs.some(p => p.device.shows) && <ShowRow />}
    <Toggle label="Pads play the drums" value={padDrums} onChange={v => setSettings({ padDrums: v })}
      help="The pads of a MIDI controller (channel 10) play the track that has a drum kit, whichever track is shown. Which drum each plays is chosen in the drum view, under Drums… The keys play the track shown. Without a drum kit in the song, the pads play the track shown too." />
    <Toggle label="MIDI controls wait for the knob" value={midiPickup} onChange={v => setSettings({ midiPickup: v })}
      help="A knob or fader on a controller takes over only once it has reached the position of the knob on screen, so the sound does not jump. Off, it moves the knob at once." />
  </>;
}
