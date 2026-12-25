// The decoration of Synthwave: a striped sun setting behind mountains, over a grid that runs to the horizon.
import { at, fadingGround, FLOOR, gradient, picture, rows, SMALL, type Decoration } from './drawing';

const DEFS = `<defs>${gradient('sun', [[0, '#ffe14a'], [0.5, '#ff7a5c'], [1, '#ff2e97']])}${gradient('sky', [[0, '#2a0f5c', 0], [1, '#a02a8f', 0.55]])}${gradient('ground', [[0, '#3c1273'], [1, '#120626']])}${gradient('glow', [[0, '#ff4fb0', 0.5], [1, '#ff4fb0', 0]], true)}</defs>`;

/** The sun with its middle at 0, cut into stripes towards its foot: 100 to each side. */
const DISC = `<path d="${[[-100, 0], [6, 20], [27, 40], [49, 60], [73, 82]].map(([from, to]) => { const half = (y: number) => Math.round(Math.sqrt(Math.max(0, 10000 - y * y))); return `M${-half(from)} ${from}A100 100 0 0 0 ${-half(to)} ${to}H${half(to)}A100 100 0 0 0 ${half(from)} ${from}z`; }).join('')}" fill="url(#sun)"/>`, SUN = `<circle r="170" fill="url(#glow)"/>${DISC}`;
/** The ground from its horizon at y = 0 down to h, w wide, with the lines of the grid. */
function grid(w: number, h: number): string {
  const rows = [0, 0.05, 0.12, 0.21, 0.33, 0.48, 0.67, 0.9].map(k => `M0 ${Math.round(h * k)}H${w}`).join('');
  const rays = Array.from({ length: 41 }, (_, i) => `M${w / 2 + (i - 20) * w / 60} 0L${w / 2 + (i - 20) * w / 5} ${h}`).join('');
  return `<rect width="${w}" height="${h}" fill="url(#ground)"/><path d="${rows}${rays}" fill="none" stroke="#ff4fc0" stroke-opacity=".6" stroke-width="1.5"/><path d="M0 0H${w}" stroke="#7df3ff" stroke-width="2"/>`;
}
const MOUNTAINS = '<path d="M0 0L70-62 110-34 170-92 230-30 270-52 340 0z" fill="#1b0a3d" stroke="#43e0ff" stroke-width="1.5"/><path d="M70-62L88 0M170-92L150 0M170-92L200 0M270-52L262 0" stroke="#43e0ff" stroke-opacity=".5" fill="none"/>';
const stars = (places: [number, number][]) => `<path d="${places.map(([x, y]) => `M${x} ${y}h2v2h-2z`).join('')}" fill="#e9d8ff"/>`;

/** The pictures of Synthwave. */
export const SYNTHWAVE_DECORATION: Decoration = {
  rack: rows(1200, DEFS, '<rect y="9" width="1200" height="251" fill="url(#sky)"/>', stars([[60, 50], [150, 110], [240, 40], [330, 90], [410, 60], [770, 50], [850, 120], [930, 40], [1010, 85], [1130, 60]]),
    at(600, 200, 1.25, SUN), at(60, 260, 1, MOUNTAINS), at(800, 260, 1, MOUNTAINS), `<clipPath id="low"><rect width="1200" height="${FLOOR - 260}"/></clipPath>`, at(0, 260, 1, `<g clip-path="url(#low)">${grid(1200, FLOOR - 260)}</g>`)),
  corner: picture(420, 200, DEFS, at(250, 104, 0.6, SUN), fadingGround(at(20, 140, 0.5, MOUNTAINS), at(300, 140, 0.4, MOUNTAINS), at(0, 140, 1, grid(420, 60)))),
  small: picture(120, SMALL, DEFS, at(60, 25, 0.22, DISC), at(0, 30, 1, grid(120, 10))),
};
