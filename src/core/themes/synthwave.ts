// Synthwave: deep violet with neon pink and cyan, as a sunset in a computer game of the 1980s.
import type { ThemeColors } from '../themes';
import { DARK_COLORS } from './dark';

/** The colours of Synthwave. What is not here is as in Dark. */
export const SYNTHWAVE_COLORS: ThemeColors = {
  ...DARK_COLORS,
  // The app
  bg: '#140a2a', well: '#160b2f', lane: '#1b0e37', bar: '#1f1040', dialog: '#201142', menu: '#231348', header: '#26154e',
  raised: '#2a1755', lifted: '#301c5e', soft: '#372268', hover: '#3f2973', tip: '#110823', line: '#321e61', edge: '#472f7d',
  edgeStrong: '#5e419c', groove: '#7356a9', gap: '#07030f', gridLine: '#3e2872', gridBeat: '#2a1755', rowOut: '#120927',
  rowWhite: '#201142', rowBlack: '#160b2e', rowIn: '#271550', rowRoot: '#b0489a', outside: '#07030f',
  // Text
  ink: '#f6eaff', inkSoft: '#e2d2f3', inkDim: '#cbb7e4', mute: '#b8a0d8', faint: '#a389ca', ghost: '#8468b4', shade: '#07030f',
  // The accent
  accent: '#ff5cc8', accentInk: '#ff9bdd', accentPale: '#ffbce8', accentBg: '#55206f', accentBgSoft: '#3a1656',
  accentDeep: '#6d2a86', accentEdge: '#b84aa8', accentLine: '#93236d', onAccent: '#24031a', caution: '#ff9ade', subBg: '#282123',
  // Meanings
  on: '#5dffc0', onText: '#5dffc0', onInk: '#9dffd8', onBg: '#1f242a', onFillBg: '#1f302a', dropBg: '#2b3130', recBg: '#4c1821',
  badBg: '#34212c', focus: '#3fa0ff', focusInk: '#8cc2ff', infoBg: '#192840', infoMid: '#223a56', aiBg: '#341e23',
  aiDeep: '#28171e',
  // Clips
  clipBase: '#1e0f3e',
  // Panels, their switches, lights and knobs
  panelTop: '#2f1763', panelBottom: '#1e0e45', panelBright: '#5a3796', panelInk: '#f6eaff', panelSoft: '#dccbf0',
  panelMute: '#c3addf', panelFaint: '#8f74c0', frame: '#100822', outs: '#1f1040', outsLow: '#150b2c', outsInk: '#f6eaff',
  screw: '#817b96', screwLow: '#433d58', control: '#5a3796', controlLow: '#33196b', pad: '#6844a8', padLow: '#432880',
  padBeat: '#9e85c7', lampDark: '#130a29', knobSkirt: '#8e72bb', knobSkirtLow: '#201142', knobCap: '#6649a1',
  knobCapLow: '#1e0f3e', knobTick: '#b79fd8',
  // Displays
  screen: '#0d0620', screenDeep: '#0f0726', screenSoft: '#140a30', screenGreenBg: '#1a1040', screenLine: '#33205c',
  screenGrid: '#3a2170', screenWave: '#ff5cc8', trace: '#ff6fd0', traceC: '#ffb347',
  // Keys
  keyDown: '#ff9bdd', keyDownLow: '#ff5cc8',
  // The rack
  rack: '#190d33', rail: '#7a3fc0', railLow: '#3d1d78', rackBack: '#160b30', rackHole: '#120926',
};
