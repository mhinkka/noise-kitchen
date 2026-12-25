// The decoration of Christmas, in bright red and green with gold: candy stripes on the rails, a string of lights below each row of the rack, baubles and firs.
// The lights are drops, not round, so that none is taken for a light that says something.
import { at, FLOOR, gradient, picture, RAIL, rows, SMALL, type Decoration } from './drawing';

const RED = '#e3262e', GREEN = '#1fae4b', GOLD = '#ffcf4a', COLORS = [RED, GREEN, GOLD];
const DEFS = `<defs>${gradient('shine', [[0, '#ffffff', 0.55], [0.5, '#ffffff', 0.08], [1, '#000000', 0.25]])}<pattern id="candy" width="24" height="9" patternUnits="userSpaceOnUse"><rect width="24" height="9" fill="#fff6ee"/><path d="M0 9L9 0H21L12 9zM-24 9L-15 0H-3L-12 9z" fill="${RED}"/></pattern></defs>`;

/** A string of lights from x = 0, one drop every 40, hanging in arcs. */
const lights = (count: number) => Array.from({ length: count }, (_, i) => `<path d="M${i * 40} 0q20 7 40 0" fill="none" stroke="#0a3d1e" stroke-width="2"/>${at(i * 40 + 20, 3, 1, `<path d="M0 0C6 5 5 11 0 11S-6 5 0 0z" fill="${COLORS[i % 3]}"/><path d="M-1.5 5v3" stroke="#ffffff" stroke-opacity=".7" stroke-width="1.5"/>`)}`).join('');
/** A bauble hanging from y = 0 on a thread of this length. */
const bauble = (thread: number, r: number, color: string) => `<path d="M0 0V${thread}" stroke="${GOLD}" stroke-width="1.5"/><rect x="-5" y="${thread - 3}" width="10" height="8" rx="2" fill="${GOLD}"/><circle cy="${thread + r + 3}" r="${r}" fill="${color}"/><path d="M${-r + 1} ${thread + r}q${r - 1} 10 ${2 * r - 2} 0v6q${-r + 1} 10 ${-2 * r + 2} 0z" fill="${color === GOLD ? RED : GOLD}"/><circle cy="${thread + r + 3}" r="${r}" fill="url(#shine)"/>`;
/** A fir standing on y = 0, about 100 high. */
const FIR = `<path d="M-6 0V-14H6V0z" fill="#6b4226"/><path d="M0-104L22-66H12L32-38H18L42-10H-42L-18-38H-32L-12-66H-22z" fill="${GREEN}"/><path d="M0-104L22-66H12L32-38H18L42-10H0z" fill="#168a3a"/><path d="M0-118l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z" fill="${GOLD}"/><g fill="${RED}"><path d="M-14-46l5 5-5 6-5-6zM10-58l4 5-4 5-4-5zM20-24l5 5-5 6-5-6zM-8-22l5 5-5 6-5-6z"/></g>`;
/** A candy cane standing on y = 0. */
const CANE = `<path d="M0 0V-52a13 13 0 0 1 26 0v6" fill="none" stroke="#fff6ee" stroke-width="10" stroke-linecap="round"/><path d="M0 0V-52a13 13 0 0 1 26 0v6" fill="none" stroke="${RED}" stroke-width="10" stroke-dasharray="8 9"/>`;

/** The pictures of Christmas. */
export const CHRISTMAS_DECORATION: Decoration = {
  rack: rows(1200, DEFS, `<rect width="1200" height="${RAIL}" fill="url(#candy)"/>`, at(0, FLOOR, 1, `<rect width="1200" height="${RAIL}" fill="url(#candy)"/>`), at(0, FLOOR + RAIL + 1, 1, lights(30)),
    ...([[90, 60, 24, 0], [170, 120, 18, 2], [330, 40, 20, 1], [520, 90, 26, 0], [600, 34, 17, 1], [800, 70, 22, 2], [905, 130, 24, 0], [1080, 50, 24, 1]] as const).map(([x, thread, r, c]) => at(x, RAIL, 1, bauble(thread, r, COLORS[c]))),
    at(240, FLOOR, 1.7, FIR), at(345, FLOOR, 1.15, FIR), at(440, FLOOR, 1, CANE), at(720, FLOOR, 1.4, FIR), at(990, FLOOR, 1.9, FIR), at(1110, FLOOR, 1.2, FIR), at(830, FLOOR, 0.9, CANE)),
  corner: picture(420, 200, DEFS, at(130, 198, 0.9, FIR), at(230, 198, 1.45, FIR), at(340, 198, 1.1, FIR), at(65, 198, 0.9, CANE), at(395, 198, 0.7, CANE)),
  small: picture(150, SMALL, DEFS, at(0, 3, 1.2, lights(3)), at(104, 38, 0.3, FIR), at(130, 38, 0.27, FIR)),
};
