// The panel beside the rack that says what each control of the connected MIDI device does. A control gets its tick when the
// app hears it, so the panel also shows whether all of them arrive.
import { useEffect, useState } from 'react';
import type { MidiDevice } from '../../core/midiDevices';
import { midiPorts } from '../midi';
import { useSettings } from '../settings';

/** For how long a control stays lit after it was used, in ms. */
const LIT = 400;

/** The panel for a device. To be given the device as its key, as another one starts without ticks. onHide: the close button was pressed. */
export function ControllerGuide({ device, onHide }: { device: MidiDevice; onHide(): void }) {
  const { countIn, countInBars } = useSettings();
  const [heard, setHeard] = useState<ReadonlySet<string>>(new Set());
  const [now, setNow] = useState<string | null>(null);
  useEffect(() => {
    let timer = 0;
    const stop = midiPorts.monitor((d, port) => {
      const part = port.device === device && port.on && device.partOf(d);
      if (!part) return;
      setHeard(h => (h.has(part.name) ? h : new Set(h).add(part.name)));
      setNow(part.name);
      clearTimeout(timer);
      timer = window.setTimeout(() => setNow(null), LIT);
    });
    return () => { stop(); clearTimeout(timer); };
  }, [device]);
  return (
    <aside className="guide" id="guide" aria-label={`What the controls of the ${device.name} do`}>
      <button className="close guide-close" aria-label="Hide the controls" title="Hide this panel (Settings, the cog in the toolbar, brings it back)" onClick={onHide}>×</button>
      <h2>{device.name}</h2>
      <p className="lead">Try each control. It gets a tick when the app hears it.</p>
      <ol>
        {device.parts.map(p => (
          <li key={p.name} className={`${heard.has(p.name) ? 'ok' : ''}${now === p.name ? ' cdev-now' : ''}`}>
            <b>{p.name}</b>
            <span>{p.does}</span>
          </li>
        ))}
      </ol>
      <h3>Record yourself</h3>
      <ul className="tips">
        <li>Press the red button in the toolbar and play.{countIn && ` ${countInBars === 2 ? 'Two bars are' : 'One bar is'} counted in first.`} The notes appear in the track you see. Press it again to stop.</li>
        <li>For drums, choose the track with the drum kit first, then record in the same way.</li>
        <li>Undo takes back a whole recording.</li>
      </ul>
      {device.tips.length > 0 && <>
        <h3>Good to know</h3>
        <ul className="tips">{device.tips.map(t => <li key={t}>{t}</li>)}</ul>
      </>}
    </aside>
  );
}
