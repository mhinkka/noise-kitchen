// The decoration of Misty Autumn: hills that fade into the fog one behind the other, bare trees, and the last leaves falling. Nearly all of it is gray.
import { at, fadingGround, gradient, picture, rows, SMALL, type Decoration } from './drawing';

const DEFS = `<defs>${gradient('fog', [[0, '#e3e5e3', 0], [0.5, '#e3e5e3', 0.75], [1, '#e3e5e3', 0]])}${gradient('far', [[0, '#a3a7a5'], [1, '#c0c3c1']])}${gradient('middle', [[0, '#8b908e'], [1, '#b3b7b5']])}${gradient('near', [[0, '#737775'], [1, '#8f9391']])}${gradient('pale', [[0, '#f1f1ec', 0.9], [0.35, '#f1f1ec', 0.5], [1, '#f1f1ec', 0]], true)}</defs>`;

/** A bare tree, 150 high, that stands at 0. Farther ones are paler. */
const tree = (color: string) => `<g fill="none" stroke="${color}" stroke-linecap="round"><path d="M0 0C3-34-3-60 1-92" stroke-width="7"/><path d="M0-62C-10-84-26-92-34-116M1-78C12-98 26-104 32-128M1-90C-2-112 4-128 0-150" stroke-width="3.5"/><path d="M-18-90C-30-92-40-98-48-96M-28-104C-26-116-22-124-24-134M17-102C28-102 38-108 48-106M26-112C22-124 18-132 20-142M1-118C-6-128-10-132-12-144M1-122C8-130 10-136 12-146" stroke-width="1.8"/></g>`;
/** A leaf of 20 from tip to stalk, turned by some degrees. */
const leaf = (x: number, y: number, turn: number, color: string) => `<g transform="translate(${x} ${y}) rotate(${turn})"><path d="M0-10C8-5 8 4 0 9C-8 4-8-5 0-10z" fill="${color}"/><path d="M0-7V14" stroke="#5f4a3a" stroke-width="1.1" fill="none"/></g>`;
const RUST = '#a5673f', OCHRE = '#b08d4c', BROWN = '#85695a';
/** A line of hills down to y = `foot`, through these tops and valleys. It lies level at each of them, so that a row goes on into the next without a notch. */
const hills = (fill: string, foot: number, ...through: [x: number, y: number][]) => `<path d="M0 ${foot}V${through[0][1]}${through.slice(1).map(([x, y], i) => { const [from, before] = through[i], middle = (from + x) / 2; return `C${middle} ${before} ${middle} ${y} ${x} ${y}`; }).join('')}V${foot}z" fill="url(#${fill})"/>`;
/** A bank of fog, w wide and 90 high. */
const fog = (x: number, y: number, w: number) => `<rect x="${x}" y="${y}" width="${w}" height="90" fill="url(#fog)"/>`;

/** The pictures of Misty Autumn. */
export const AUTUMN_DECORATION: Decoration = {
  rack: rows(1200, DEFS, at(820, 110, 1, '<circle r="110" fill="url(#pale)"/>'),
    hills('far', 371, [0, 238], [170, 186], [400, 228], [700, 160], [960, 226], [1200, 238]), fog(0, 205, 1200), at(520, 262, 0.7, tree('#9a9e9c')), at(1010, 272, 0.75, tree('#9a9e9c')),
    hills('middle', 371, [0, 292], [220, 258], [560, 296], [900, 246], [1200, 292]), fog(0, 262, 1200), at(250, 335, 1.1, tree('#7b807e')), at(735, 330, 1, tree('#7b807e')),
    hills('near', 371, [0, 348], [260, 328], [600, 350], [920, 318], [1200, 348]), at(150, 360, 1.55, tree('#565a59')), at(880, 358, 1.7, tree('#565a59')),
    leaf(330, 150, 40, RUST), leaf(420, 240, -65, OCHRE), leaf(610, 120, 110, BROWN), leaf(690, 300, 20, RUST), leaf(1060, 170, -30, OCHRE), leaf(1130, 300, 75, RUST), leaf(60, 260, -100, BROWN)),
  corner: picture(420, 200, DEFS, at(300, 70, 0.62, '<circle r="110" fill="url(#pale)"/>'),
    fadingGround('<path d="M0 150Q110 100 220 138T420 128V200H0z" fill="url(#far)"/><path d="M0 172Q130 138 260 166T420 158V200H0z" fill="url(#middle)"/>', fog(0, 120, 420), '<path d="M0 192Q140 172 270 188T420 182V200H0z" fill="url(#near)"/>'),
    at(180, 172, 0.55, tree('#8b908e')), at(250, 192, 0.95, tree('#666a69')), at(345, 194, 1.15, tree('#565a59')), leaf(200, 70, 40, RUST), leaf(290, 130, -60, OCHRE), leaf(130, 120, 100, BROWN)),
  small: picture(120, SMALL, DEFS, '<path d="M8 40Q40 24 70 34T112 40z" fill="url(#middle)"/>', at(46, 38, 0.22, tree('#7b807e')), at(78, 39, 0.24, tree('#565a59')), leaf(24, 14, 40, RUST), leaf(100, 20, -50, OCHRE)),
};
