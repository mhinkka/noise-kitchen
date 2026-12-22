// A level meter: a standing bar for each channel, green at the bottom, through yellow, to red at the top.
import { useRef } from 'react';
import { meterFall, meterHeight } from '../core/levels';
import { useRaf } from './hooks';

/** The meter. read: the peak of each of its two channels now, where 1 is full scale; label: what it shows, as its tooltip; onPeak: told the louder of the two at every frame. */
export function LevelMeter({ read, label, onPeak }: { read(): readonly [number, number]; label: string; onPeak?(peak: number): void }) {
  const covers = useRef<(HTMLElement | null)[]>([]);
  const shown = useRef([0, 0]), last = useRef(0);
  useRaf(() => {
    const now = performance.now(), seconds = Math.min(1, (now - last.current) / 1000);
    last.current = now;
    const peaks = read();
    onPeak?.(Math.max(...peaks));
    peaks.forEach((peak, i) => {
      const h = meterFall(shown.current[i], meterHeight(peak), seconds);
      if (h === shown.current[i]) return; // written only when it changes, as it is read at every frame
      shown.current[i] = h;
      // The bar is always whole; what covers it from the top shrinks, so each height keeps its colour
      if (covers.current[i]) covers.current[i]!.style.transform = `scaleY(${1 - h})`;
    });
  });
  return (
    <span className="lvlm" role="img" aria-label={label} title={label}>
      {[0, 1].map(i => <i key={i}><b ref={el => { covers.current[i] = el; }} /></i>)}
    </span>
  );
}
