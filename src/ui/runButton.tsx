// The Run button of a sequencer or a clock. Its light tells whether the module runs now and what runs it, which is often not the button: green for
// Run itself, yellow for notes of the track, held keys or a clock patched in, and dim while it is switched on but waits. See decision 203.
import { useRef } from 'react';
import type { AudioModule } from '../audio/AudioModule';
import type { RanBy } from '../audio/songClock';
import { useAudio, usePanel } from './context';
import { T } from './controls';
import { useRaf } from './hooks';

/** A module that can tell what runs it now. */
interface Runs { ranBy(): RanBy }

/** The button, for the parameter run. className: as of T. */
export function RunT({ className = 'sw run' }: { className?: string }) {
  const { a } = usePanel(), audio = useAudio<AudioModule & Runs>(), box = useRef<HTMLSpanElement>(null);
  useRaf(() => {
    const by = audio()?.ranBy() ?? 'nothing';
    if (box.current && box.current.dataset.by !== by) box.current.dataset.by = by;
  });
  return <span className="runt" ref={box}><T p="run" className={className} labels={['Run', 'Stop']} onToggle={() => a.engine.resume()} /></span>;
}
