// The Welcome dialog's way to start with a MIDI keyboard: by its name once it is connected, or how to connect one.
import { inFrame } from '../../audio/pageAccess';
import { midiPorts, midiTrouble, useMidiStatus, usePlayedDevice } from '../midi';

/** onStart opens the quick start. Shows nothing where the browser has no MIDI, but says so inside another page, as this one works outside it. */
export function MidiStart({ onStart }: { onStart(): void }) {
  const { state } = useMidiStatus(), device = usePlayedDevice();
  if (state === 'none' && !inFrame()) return null;
  if (device) {
    return (
      <section className="welcome-start welcome-midi">
        <div>
          <h4>Play with your {device.name}</h4>
          <p className="welcome-desc">It is connected. Opens a new song with an instrument for the keys and a drum kit for the pads, ready to record, and shows what each control does.</p>
        </div>
        <button className="primary" onClick={onStart}>Start playing</button>
      </section>
    );
  }
  // Most people have none, so it comes first that nothing is missing without one
  const trouble = midiTrouble(state), text = {
    none: `It is optional: everything works without one too. ${trouble}`,
    idle: 'It is optional: everything works without one too. If you have one, let the browser use it, and start with an instrument ready to play.',
    asking: 'Your browser asks whether this page may use MIDI devices. Allow it if you have one, and the app finds it. Without one you can say no: everything works just as well.',
    refused: 'If not, there is nothing to do: everything works fine without one. If you have one, allow MIDI for this site in the browser’s settings, then try again.',
    open: 'It is optional: everything works without one too. If you have one, plug it in, and the app finds it by itself.',
  }[state];
  return (
    <section className="welcome-start welcome-midi">
      <div><h4>Have a MIDI keyboard?</h4><p className="welcome-desc">{text}</p></div>
      {state === 'none' && <button disabled title={trouble!}>Connect</button>}
      {(state === 'idle' || state === 'refused') && <button onClick={() => void midiPorts.open(true)}>{state === 'idle' ? 'Connect' : 'Try again'}</button>}
    </section>
  );
}
