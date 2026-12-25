// The decoration of Summer afternoon: a low sun over golden hills, with sunflowers.
import { at, fadingGround, FLOOR, gradient, picture, rows, SMALL, type Decoration } from './drawing';

const DEFS = `<defs>${gradient('light', [[0, '#fff3b8', 0.95], [0.35, '#ffd86a', 0.5], [1, '#ffcf6a', 0]], true)}${gradient('far', [[0, '#f0bf62'], [1, '#e6a748']])}${gradient('near', [[0, '#c9a63c'], [1, '#9b8a2e']])}</defs>`;
const DISC = '<circle r="44" fill="#fff0a8"/><circle r="38" fill="#ffd23f"/>', LIGHT = '<circle r="230" fill="url(#light)"/>', SUN = LIGHT + DISC;
/** A sunflower standing on y = 0, about 100 high. */
const FLOWER = `<path d="M0 0Q-4-40 0-78" stroke="#6f8a26" stroke-width="5" fill="none"/><path d="M-1-28Q-26-44-32-26-18-14-1-28zM0-44Q24-58 30-42 18-30 0-44z" fill="#7f9b2c"/><g transform="translate(0 -84)">${Array.from({ length: 12 }, (_, i) => `<ellipse cy="-17" rx="5.5" ry="11" fill="${i % 2 ? '#ffb81f' : '#ffcb3a'}" transform="rotate(${i * 30})"/>`).join('')}<circle r="11" fill="#6b3d16"/><circle r="6" fill="#8a5322"/></g>`;
const BIRD = '<path d="M-14 0Q-7-9 0 0 7-9 14 0" fill="none" stroke="#a8743c" stroke-width="2.5" stroke-linecap="round"/>';

/** The pictures of Summer afternoon. */
export const SUMMER_DECORATION: Decoration = {
  rack: rows(1240, DEFS, at(900, 150, 1, SUN), at(420, 90, 1, BIRD), at(470, 112, 0.7, BIRD), at(380, 122, 0.6, BIRD),
    '<path d="M0 280Q160 220 340 268T700 250T1000 262T1240 280V371H0z" fill="url(#far)"/><path d="M0 326Q200 280 420 322T860 308T1240 326V371H0z" fill="url(#near)"/>',
    at(130, FLOOR, 1.3, FLOWER), at(190, FLOOR, 1.05, FLOWER), at(235, FLOOR, 1.45, FLOWER), at(620, FLOOR, 1.2, FLOWER), at(670, FLOOR, 0.95, FLOWER), at(1060, FLOOR, 1.35, FLOWER), at(1115, FLOOR, 1.1, FLOWER)),
  corner: picture(420, 200, DEFS, at(300, 80, 0.34, LIGHT), at(300, 80, 0.6, DISC), at(120, 60, 0.8, BIRD), at(150, 76, 0.6, BIRD), fadingGround('<path d="M0 200Q90 130 210 158T420 140V200z" fill="url(#far)"/><path d="M0 200Q140 160 260 182T420 172V200z" fill="url(#near)"/>'), at(170, 200, 0.9, FLOWER), at(212, 200, 1.15, FLOWER), at(390, 200, 1, FLOWER)),
  small: picture(120, SMALL, DEFS, at(88, 20, 0.36, DISC), at(24, 40, 0.36, FLOWER), at(42, 40, 0.3, FLOWER)),
};
