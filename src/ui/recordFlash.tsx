// A flash around the page at the moment a recording begins, after the count-in or once the song reaches the part to record: from then on what is
// played counts.
import { useEffect, useRef } from 'react';
import type { Engine } from '../audio/Engine';
import { RecordingStart } from '../core/recordingStart';

/** How long it takes to fade, in ms. */
const FADE = 700;

/** The flash, out of sight until it is due. recording: whether a recording goes on, its count-in included. */
export function RecordFlash({ engine, recording }: { engine: Engine; recording: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!recording) return;
    const { recorder } = engine, start = new RecordingStart();
    let frame = 0;
    const look = () => {
      if (start.seen(recorder.takes, recorder.placeNow() !== undefined, performance.now() / 1000)) box.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE, easing: 'ease-out' });
      frame = requestAnimationFrame(look);
    };
    look();
    return () => cancelAnimationFrame(frame);
  }, [engine, recording]);
  return <div className="rec-flash" ref={box} aria-hidden="true" />;
}
