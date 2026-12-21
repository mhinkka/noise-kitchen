// The toolbar's button that puts knobs back on their lines. A knob turned while the song plays leaves its line, and this button is there
// for as long as one is off. Stopping the song does the same.
import { useSyncExternalStore } from 'react';
import type { Engine } from '../audio/Engine';

/** The button, or nothing while every knob follows its line. */
export function BackToLine({ engine: { automation } }: { engine: Engine }) {
  const off = useSyncExternalStore(automation.subscribe, () => automation.offLine);
  if (!off) return null;
  return (
    <button className="backline" onClick={() => automation.back()}
      title={`You turned ${off === 1 ? 'a knob that follows a line' : `${off} knobs that follow lines`}, so ${off === 1 ? 'it stays' : 'they stay'} where you put ${off === 1 ? 'it' : 'them'}. Click to go back to the line${off === 1 ? '' : 's'}. Stopping the song does that too.`}>
      Back to the line
    </button>
  );
}
