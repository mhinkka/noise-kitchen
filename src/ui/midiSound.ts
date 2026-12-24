// Sound for a MIDI keyboard played before anything on the page was clicked, as after a reload. Browsers hold sound back until a click or a key,
// and a note from a MIDI device is neither: the user is told, and the first click anywhere lets the sound start.
import { useEffect } from 'react';
import type { Engine } from '../audio/Engine';
import { isNoteOn } from '../core/midiMessage';
import { useLatest } from './hooks';
import { midiPorts } from './midi';
import { soundOn } from './soundOn';

/** How long the sound gets to start by itself before the user is told, in ms. */
const PATIENCE = 300;
const TOLD = 'Click anywhere on the page to hear your MIDI keyboard: the browser holds sound back until then.';

/** What the watcher needs: the sound, and the page. */
interface SoundHost {
  isRunning(): boolean;
  /** Asks for sound, also ending a pause. */
  start(): void;
  tell(text: string): void;
  /** Calls cb at the next click or key on the page. Returns a function that stops waiting. */
  onGesture(cb: () => void): () => void;
}

/** Sees to it that notes from MIDI devices are heard. */
export class MidiSound {
  private timer?: ReturnType<typeof setTimeout>;
  private stopWaiting?: () => void;

  constructor(private readonly host: SoundHost) {}

  /** A note was played. */
  note() {
    if (this.host.isRunning()) return;
    this.host.start();
    this.timer ??= setTimeout(() => {
      this.timer = undefined;
      if (this.host.isRunning()) return;
      this.host.tell(TOLD);
      this.stopWaiting ??= this.host.onGesture(() => { this.stopWaiting = undefined; this.host.start(); });
    }, PATIENCE);
  }

  /** Waits for nothing any more. */
  end() {
    clearTimeout(this.timer);
    this.stopWaiting?.();
    this.timer = this.stopWaiting = undefined;
  }
}

/** Calls cb once, at the next click or key. */
function nextGesture(cb: () => void) {
  const stop = () => { removeEventListener('click', go, true); removeEventListener('keydown', go, true); }, go = () => { stop(); cb(); };
  addEventListener('click', go, true);
  addEventListener('keydown', go, true);
  return stop;
}

/** Watches the notes of the MIDI inputs that are on. tell: shows the user a message for a moment. */
export function useMidiSound(engine: Engine, tell: (text: string) => void) {
  const latest = useLatest(tell);
  useEffect(() => {
    const sound = new MidiSound({ isRunning: engine.isRunning, start: () => soundOn(engine), tell: t => latest.current(t), onGesture: nextGesture });
    const stop = midiPorts.monitor((d, port) => { if (port.on && isNoteOn(d)) sound.note(); });
    return () => { stop(); sound.end(); };
  }, [engine, latest]);
}
