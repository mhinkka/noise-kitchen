// What the decorations of the themes are made of: small pictures drawn as SVG text, so that nothing is loaded and the page's security policy need not
// allow anything. They stand still and lie behind everything (docs/themes-plan.md, decision 5).

/** The pictures of a theme, each a whole SVG. */
export interface Decoration {
  /** Behind the modules, over and over: made with `rows`. */
  rack: string;
  /** In the bottom right corner of the tracks' empty space, and in the theme's picture in Settings. */
  corner: string;
  /** In the title bar of the Welcome dialog, SMALL high. */
  small: string;
}

/** The heights of a row of the rack with the gap below it, of its rails, and of the title bar's picture; the y where the lower rail begins. These are those of .rack in the styles. */
export const ROW = 396, RAIL = 9, FLOOR = 371, SMALL = 40;

/** A whole picture. */
export const picture = (w: number, h: number, ...parts: string[]) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${parts.join('')}</svg>`;

/** Ground for the corner picture, 420 wide and 200 high, that fades away at both ends, as it would else end there as if cut off. What stands on it is drawn whole. */
export const fadingGround = (...parts: string[]) => {
  const stops = [[0, 0], [0.12, 0.12], [0.25, 0.5], [0.38, 0.88], [0.5, 1], [0.86, 1], [0.93, 0.5], [1, 0]].map(([place, shown]) => `<stop offset="${place}" stop-color="#fff" stop-opacity="${shown}"/>`).join('');
  return `<linearGradient id="ends">${stops}</linearGradient><mask id="fade" maskUnits="userSpaceOnUse" x="0" y="0" width="420" height="200"><rect width="420" height="200" fill="url(#ends)"/></mask><g mask="url(#fade)">${parts.join('')}</g>`;
};

/** The picture behind the rack, of one row that is w wide: what stands in it stands on the lower rail (FLOOR). Every second row is shifted by half, so that a sun or a moon is not above another. */
export const rows = (w: number, defs: string, ...parts: string[]) => picture(w, 2 * ROW, defs, `<g id="row">${parts.join('')}</g>`, ...[-w / 2, w / 2].map(x => `<use href="#row" x="${x}" y="${ROW}"/>`));

/** A part put somewhere else, and made larger or smaller. */
export const at = (x: number, y: number, size: number, part: string) => `<g transform="translate(${x} ${y}) scale(${size})">${part}</g>`;

/** A gradient by its colours, each with its place from 0 to 1 and perhaps how much shows. Without `round` it goes downwards. */
export function gradient(id: string, stops: [place: number, color: string, alpha?: number][], round = false): string {
  const tag = round ? 'radialGradient' : 'linearGradient', way = round ? '' : ' x2="0" y2="1"';
  return `<${tag} id="${id}"${way}>${stops.map(([place, color, alpha = 1]) => `<stop offset="${place}" stop-color="${color}" stop-opacity="${alpha}"/>`).join('')}</${tag}>`;
}

/** A picture as a CSS image. */
export const cssImage = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
