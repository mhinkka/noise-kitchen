// The decoration of Winter day: snowy hills and firs, a pale sun, flakes that hang still, and icicles under the upper rail.
import { at, fadingGround, FLOOR, gradient, picture, RAIL, rows, SMALL, type Decoration } from './drawing';

const DEFS = `<defs>${gradient('sun', [[0, '#ffffff', 0.95], [0.4, '#fff8e0', 0.45], [1, '#ffffff', 0]], true)}${gradient('hill', [[0, '#ffffff'], [1, '#dbe9f5']])}${gradient('ice', [[0, '#ffffff'], [1, '#9cc9ea', 0.7]])}</defs>`;
const SUN = '<circle r="150" fill="url(#sun)"/><circle r="30" fill="#fffbea"/>';
/** A fir with snow on it, standing on y = 0, about 100 high. */
const FIR = '<path d="M-5 0V-12H5V0z" fill="#5d5148"/><path d="M0-104L22-66H12L32-38H18L42-10H-42L-18-38H-32L-12-66H-22z" fill="#3f7486"/><path d="M0-104L22-66Q12-72 6-66T-8-68-22-66zM-12-60L12-60 32-38Q20-46 10-38T-12-41-32-38zM-18-32H18L42-10Q28-20 14-11T-14-14-42-10z" fill="#ffffff"/>';
const FLAKE = `<g stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" fill="none">${[0, 60, 120].map(a => `<path d="M0-14V14M-4-11l4 4 4-4M-4 11l4-4 4 4" transform="rotate(${a})"/>`).join('')}</g>`;
/** Icicles from x = 0, w wide in all. */
const icicles = (w: number) => `<path d="M0 0H${w}${Array.from({ length: Math.floor(w / 20) }, (_, i) => `L${w - i * 20 - 6} ${[16, 34, 11, 24, 44, 14, 20][i % 7]}L${w - i * 20 - 14} 3`).join('')}L0 0z" fill="url(#ice)"/>`;

/** The pictures of Winter day. */
export const WINTER_DECORATION: Decoration = {
  rack: rows(1240, DEFS, at(860, 120, 1, SUN), at(80, RAIL, 1, icicles(200)), at(560, RAIL, 1, icicles(140)), at(1020, RAIL, 1, icicles(160)),
    ...([[60, 110, 1], [160, 190, 0.7], [330, 90, 1.2], [420, 200, 0.8], [520, 130, 0.6], [640, 170, 1.1], [740, 80, 0.8], [980, 180, 1], [1100, 120, 0.7], [1190, 210, 0.9]] as const).map(([x, y, size]) => at(x, y, size, FLAKE)),
    '<path d="M0 290Q170 230 350 276T720 258T1010 270T1240 290V371H0z" fill="#e6f0f8"/>', at(270, 330, 1, FIR), at(340, 336, 0.75, FIR), at(790, 326, 0.9, FIR),
    `<path d="M0 336Q210 296 430 332T870 320T1240 336V${FLOOR}H0z" fill="url(#hill)"/>`, at(130, FLOOR, 1.6, FIR), at(610, FLOOR, 1.35, FIR), at(1050, FLOOR, 1.7, FIR), at(1150, FLOOR, 1.1, FIR)),
  corner: picture(420, 200, DEFS, at(320, 78, 0.5, SUN), at(120, 60, 0.9, FLAKE), at(210, 40, 0.7, FLAKE), at(390, 90, 0.8, FLAKE), fadingGround('<path d="M0 200Q110 130 230 160T420 146V200z" fill="#e6f0f8"/><path d="M0 200Q140 162 270 184T420 176V200z" fill="url(#hill)"/>'), at(200, 184, 0.8, FIR), at(270, 200, 1.25, FIR), at(360, 200, 0.95, FIR)),
  small: picture(120, SMALL, DEFS, at(24, 20, 0.7, FLAKE), at(52, 14, 0.45, FLAKE), at(80, 40, 0.36, FIR), at(104, 40, 0.28, FIR)),
};
