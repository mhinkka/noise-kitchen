// A sample to hear: a button that plays it, and its wave with a line where it plays. For the samples window and for the properties of a sample.
import { useMemo, useRef, useSyncExternalStore } from 'react';
import { useRaf } from '../hooks';
import { PLAYING_COLOR } from '../playLines';
import { outline } from '../tracks/clipWave';
import { takePeaks } from '../tracks/takePeaks';
import type { SampleListening } from './samplePreview';

/** How many points the wave is drawn with. */
const WAVE_POINTS = 300;

/** The line, moved as the sample plays. */
function PlayLine({ place }: { place(): number | null }) {
  const line = useRef<SVGLineElement>(null);
  useRaf(() => {
    const at = place();
    line.current?.setAttribute('visibility', at === null ? 'hidden' : 'visible');
    if (at !== null) line.current?.setAttribute('transform', `translate(${at} 0)`);
  });
  return <line ref={line} y1={-1} y2={1} stroke={PLAYING_COLOR} strokeWidth={1.5} vectorEffect="non-scaling-stroke" visibility="hidden" />;
}

/** The button and the wave. listening: what plays samples there. */
export function SampleHear({ id, name, listening }: { id: string; name: string; listening: SampleListening }) {
  const peaks = useSyncExternalStore(takePeaks.subscribe, () => takePeaks.get(id)), playing = listening.playing === id;
  const d = useMemo(() => (typeof peaks === 'string' ? '' : outline(peaks, 0, 1, WAVE_POINTS)), [peaks]);
  return (
    <div className="smw-hear">
      <button type="button" onClick={() => listening.toggle(id)} aria-label={playing ? `Stop ${name}` : `Play ${name}`}>{playing ? '■' : '▶'}</button>
      <svg className="smw-wave" viewBox="0 -1 1 2" preserveAspectRatio="none" aria-hidden="true">{d && <path d={d} />}{playing && <PlayLine place={listening.place} />}</svg>
    </div>
  );
}
