// The decoration of Seventies: broad stripes in orange and brown that swing up and down along the wall, with flowers, as on wallpaper of the time.
import { at, picture, rows, SMALL, type Decoration } from './drawing';

/** The stripes, from the one inside a bend to the one outside. */
const STRIPES = ['#f0b03c', '#ec8a2c', '#cf5a2a', '#8f3f26', '#e8d3a4'];
/** Each stripe drawn by `path`, which is told how far it is from the middle one. */
const stripes = (width: number, path: (off: number) => string) => STRIPES.map((c, i) => `<path d="${path((i - 2) * width)}" fill="none" stroke="${c}" stroke-width="${width - 1}"/>`).join('');

/** The stripes along a row: at the height `low`, up by twice the radius r of the bends between the places `from` and `to`, and down again. */
const wave = (w: number, low: number, r: number, from: number, to: number) => stripes(16, d =>
  `M0 ${low + d}H${from}A${r + d} ${r + d} 0 0 0 ${from + r + d} ${low - r}A${r - d} ${r - d} 0 0 1 ${from + 2 * r} ${low - 2 * r + d}H${to - 2 * r}A${r - d} ${r - d} 0 0 1 ${to - r - d} ${low - r}A${r + d} ${r + d} 0 0 0 ${to} ${low + d}H${w}`);
/** The stripes as an arch, with its middle at 0 on the ground. */
const arch = (r: number, width: number) => stripes(width, d => `M${-r - d} 0A${r + d} ${r + d} 0 0 1 ${r + d} 0`);
/** A flower of 60 to each side, with petals of this colour. */
const flower = (petals: string) => `${Array.from({ length: 8 }, (_, i) => `<ellipse cy="-38" rx="14" ry="22" fill="${petals}" transform="rotate(${i * 45})"/>`).join('')}<circle r="20" fill="#5a2f1a"/><circle r="11" fill="#f0b03c"/>`;

/** The pictures of Seventies. */
export const SEVENTIES_DECORATION: Decoration = {
  rack: rows(1200, '', wave(1200, 290, 90, 230, 970), at(600, 265, 1.1, flower('#ec8a2c')), at(480, 300, 0.7, flower('#e8d3a4')), at(715, 305, 0.6, flower('#cf5a2a')), at(110, 130, 0.9, flower('#cf5a2a')), at(1090, 110, 0.7, flower('#e8d3a4'))),
  corner: picture(420, 200, at(270, 200, 1, arch(96, 16)), at(80, 140, 0.8, flower('#ec8a2c')), at(270, 170, 0.4, flower('#e8d3a4'))),
  small: picture(120, SMALL, at(74, SMALL, 1, arch(24, 6)), at(22, 21, 0.28, flower('#ec8a2c'))),
};
