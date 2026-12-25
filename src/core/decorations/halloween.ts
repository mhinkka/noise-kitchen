// The decoration of Halloween: carved pumpkins lit from inside, with a moon and bats.
import { at, fadingGround, FLOOR, gradient, picture, rows, SMALL, type Decoration } from './drawing';

const DEFS = `<defs>${gradient('lit', [[0, '#fff0a0'], [0.6, '#ffd24a'], [1, '#ffb02a']], true)}${gradient('glow', [[0, '#ff9a2a', 0.45], [1, '#ff7a18', 0]], true)}${gradient('halo', [[0, '#ffe9b0', 0.35], [1, '#ffe9b0', 0]], true)}</defs>`;

/** A pumpkin standing on y = 0, about 100 wide. The two kinds have other faces. */
const pumpkin = (kind: 0 | 1) => {
  const rib = (x: number, w: number, color: string) => `<ellipse cx="${x}" cy="-38" rx="${w}" ry="38" fill="${color}" stroke="#c9540a" stroke-width="2.5"/>`;
  const eyes = kind ? '<path d="M-28-50q8-12 18 0zM10-50q10-12 18 0z"/>' : '<path d="M-28-44l9-15 9 15zM10-44l9-15 9 15z"/>';
  const mouth = kind ? '<path d="M-26-28Q0-12 26-28Q14-4 0-4T-26-28z"/>' : '<path d="M-31-30l8 6 7-5 8 7 8-7 8 7 7-5 8 6 8-6Q22-5 0-5T-31-30z"/>';
  return `<ellipse cx="0" cy="-34" rx="92" ry="66" fill="url(#glow)"/><path d="M-5-74Q-6-90-16-96l9-5Q5-94 6-74z" fill="#5f8f2f"/>${rib(-32, 20, '#e8650d')}${rib(32, 20, '#e8650d')}${rib(-17, 21, '#ff7a18')}${rib(17, 21, '#ff7a18')}${rib(0, 18, '#ff8a2c')}<g fill="url(#lit)" stroke="#8a3503" stroke-width="1.5">${eyes}<path d="M-4-36l4-8 4 8z"/>${mouth}</g>`;
};
const BAT = '<path d="M0-4l3-5 2 4Q18-16 34-8 26-6 25 2 18-3 14 3 8 0 0 10-8 0-14 3-18-3-25 2-26-6-34-8-18-16-5-5l2-4z" fill="#4a3560"/>';
const MOON = '<circle r="100" fill="url(#halo)"/><circle r="44" fill="#ffe9b0"/><g fill="#efd28c"><circle cx="-14" cy="-10" r="9"/><circle cx="14" cy="12" r="6"/><circle cx="12" cy="-20" r="4"/></g>';
/** A bare tree standing on y = 0. */
const TREE = '<path d="M0 0Q4-60 0-110M1-60Q24-84 44-88M22-79l8-24M0-84Q-22-104-40-104M-20-98l-6-22M0-108l10-30M0-108l-10-26" fill="none" stroke="#33244a" stroke-width="7" stroke-linecap="round"/>';

/** The pictures of Halloween. */
export const HALLOWEEN_DECORATION: Decoration = {
  rack: rows(1240, DEFS, at(880, 110, 1, MOON), at(760, 90, 1, BAT), at(980, 170, 0.8, BAT), at(420, 80, 0.9, BAT), at(180, 140, 0.6, BAT), at(520, 150, 0.55, BAT),
    `<path d="M0 ${FLOOR}V330Q160 290 330 326T700 318T1020 330T1240 330V${FLOOR}z" fill="#21162f"/>`, at(560, FLOOR, 1.5, TREE), at(1130, FLOOR, 1.2, TREE),
    at(170, FLOOR, 1.35, pumpkin(0)), at(275, FLOOR, 0.75, pumpkin(1)), at(700, FLOOR, 1.05, pumpkin(1)), at(960, FLOOR, 1.25, pumpkin(0)), at(1050, FLOOR, 0.6, pumpkin(1)), at(440, FLOOR, 0.55, pumpkin(0))),
  corner: picture(420, 200, DEFS, at(330, 78, 0.75, MOON), at(230, 50, 0.8, BAT), at(280, 96, 0.5, BAT), fadingGround('<path d="M0 200Q120 160 230 178T420 166V200z" fill="#21162f"/>'), at(150, 198, 0.7, pumpkin(1)), at(250, 198, 1.1, pumpkin(0)), at(345, 198, 0.85, pumpkin(1))),
  small: picture(130, SMALL, DEFS, at(28, 18, 0.7, BAT), at(66, 38, 0.36, pumpkin(0)), at(106, 38, 0.3, pumpkin(1))),
};
