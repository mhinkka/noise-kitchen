// The wave of a recording around the note chosen in it, on which another stretch can be marked by dragging.
import { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { clamp } from '../../core/params';
import type { SoundPart } from '../../core/soundParts';
import { outline } from '../tracks/clipWave';
import { takePeaks } from '../tracks/takePeaks';

/** How much is shown on either side of the note, as a share of its length, and at least, in seconds. */
const AROUND = 0.7, LEAST = 0.25;
/** The shortest stretch that can be marked, in seconds. */
const SHORTEST = 0.05;

/** The picture. onPart: another stretch was marked. */
export function PartWave({ sample, secs, part, onPart }: { sample: string; secs: number; part: SoundPart; onPart(p: SoundPart): void }) {
  const peaks = useSyncExternalStore(takePeaks.subscribe, () => takePeaks.get(sample)), box = useRef<SVGSVGElement>(null);
  /** While dragging: what is shown, which stands still meanwhile, and where it began. */
  const [drag, setDrag] = useState<{ view: SoundPart; at: number; now: SoundPart } | null>(null);
  const room = Math.max(LEAST, (part.to - part.from) * AROUND), view = drag?.view ?? { from: Math.max(0, part.from - room), to: Math.min(secs, part.to + room) }, marked = drag?.now ?? part, long = view.to - view.from;
  const d = useMemo(() => {
    if (typeof peaks === 'string') return '';
    const bin = (t: number) => clamp(Math.round((t / peaks.secs) * peaks.bins), 0, peaks.bins), a = bin(view.from), b = Math.max(a + 2, bin(view.to));
    return outline({ values: peaks.values.subarray(2 * a, 2 * b), bins: Math.min(b, peaks.bins) - a }, 0, 1, 300);
  }, [peaks, view.from, view.to]);
  const at = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); return view.from + clamp((e.clientX - r.left) / r.width, 0, 1) * long; };
  return (
    <svg ref={box} className="smw-wave mt-wave" viewBox="0 -1 1 2" preserveAspectRatio="none" role="img" aria-label="The recording around the note"
      onPointerDown={e => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); setDrag({ view, at: at(e), now: part }); }}
      onPointerMove={e => { if (drag) { const t = at(e); if (Math.abs(t - drag.at) >= SHORTEST) setDrag({ ...drag, now: { from: Math.min(t, drag.at), to: Math.max(t, drag.at) } }); } }}
      onPointerUp={() => { if (drag && drag.now !== part) onPart(drag.now); setDrag(null); }} onPointerCancel={() => setDrag(null)}>
      <rect className="mt-mark" x={(marked.from - view.from) / long} y={-1} width={(marked.to - marked.from) / long} height={2} />
      {d && <path d={d} />}
    </svg>
  );
}
