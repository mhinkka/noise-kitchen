// The lines of bars and beats behind the timeline and the piano roll, drawn as backgrounds: a repeating one for each part of the song whose bars are of one length.
import { barRuns, type Bars } from '../../core/bars';

/**
 * The lines as layers of a CSS background. until: the beat they end at; zoom: pixels to a beat; left: where the song starts, in pixels, before the
 * edge if negative; step: how many beats apart they are where bars have a length, or 0 for none.
 */
export function barLines(b: Bars, { until, zoom, left = 0 }: { until: number; zoom: number; left?: number }, color: string, step: (beatsPerBar: number) => number): string {
  const layers = barRuns(b, until).flatMap(({ from, to, length }) => {
    const gap = step(length) * zoom;
    if (!gap || left + to * zoom <= 0) return [];
    return `repeating-linear-gradient(90deg,${color} 0 1px,#0000 1px ${gap}px) ${left + from * zoom}px 0/${(to - from) * zoom}px 100% no-repeat`;
  });
  return layers.join(',') || 'none';
}
