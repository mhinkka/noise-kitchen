// Shows on a drawn envelope where each note that sounds is in it: a dot on the line for every note, moved on each frame.
import { useRef } from 'react';
import { useRaf } from '../hooks';

/** The dots, to be put in the SVG of an envelope. places: where the notes are now, in seconds from the envelope's start; put: the point of the drawing for one. */
export function EnvelopeDots({ places, put }: { places(): readonly number[]; put(secs: number): { x: number; y: number } }) {
  const g = useRef<SVGGElement>(null);
  useRaf(() => {
    const at = places(), dots = g.current;
    if (!dots) return;
    while (dots.childElementCount > at.length) dots.lastElementChild!.remove();
    while (dots.childElementCount < at.length) dots.append(document.createElementNS('http://www.w3.org/2000/svg', 'circle'));
    at.forEach((secs, i) => {
      const { x, y } = put(secs), dot = dots.children[i];
      dot.setAttribute('cx', x.toFixed(1));
      dot.setAttribute('cy', y.toFixed(1));
      dot.setAttribute('r', '3.5');
    });
  });
  return <g ref={g} className="mlt-dots" aria-hidden="true" />;
}
