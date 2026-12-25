// Summer afternoon: cream, honey and burnt orange, in low sunlight.
import type { ThemeColors } from '../themes';
import { LIGHT_COLORS } from './light';

/** The colours of Summer afternoon. What is not here is as in Light. */
export const SUMMER_COLORS: ThemeColors = {
  ...LIGHT_COLORS,
  // The app
  bg: '#fdedcc', well: '#fff8ea', lane: '#fff2d9', bar: '#fff8ea', dialog: '#fff5df', menu: '#fff8ea', header: '#fdedcc',
  raised: '#feeed0', lifted: '#f8e4bc', soft: '#f5dfb3', hover: '#f2dcad', tip: '#fff8ea', line: '#efd5a4', edge: '#dcbd86',
  edgeStrong: '#be9b66', groove: '#d2b17b', gap: '#e1c38e', gridLine: '#edd3a0', gridBeat: '#f6e2b8', rowOut: '#efd6a4',
  rowWhite: '#fff5df', rowBlack: '#fceac8', rowIn: '#fff5df', outside: '#c5a26c',
  // Text
  strong: '#28170c', ink: '#3a2414', inkSoft: '#4b301b', inkDim: '#5c3c22', mute: '#6a4627', faint: '#75502f', ghost: '#927046',
  shade: '#fff8ea',
  // The accent
  accent: '#a84300', accentInk: '#8a3700', accentPale: '#682900', accentBg: '#ffd79a', accentBgSoft: '#ffe9c4',
  accentDeep: '#f7c680', accentEdge: '#cf7031', accentLine: '#e0a279', caution: '#a84300', subBg: '#fcf4d8',
  // Meanings
  onBg: '#ebf5e5', onFillBg: '#daeed5', dropBg: '#ecf4dd', recBg: '#fcdfd6', badBg: '#fce8e1', infoBg: '#e8f1f2',
  infoMid: '#d4e7ec', aiBg: '#fceadd', aiDeep: '#fef2e7',
  // Clips
  clipBase: '#fff8ea', clipInk: '#342011',
  // Panels, their switches, lights and knobs
  panelTop: '#fffaf0', panelBottom: '#fbe4b6', panelBright: '#fffaf0', panelInk: '#3a2414', panelSoft: '#563820',
  panelMute: '#6a4627', panelFaint: '#a98a5e', frame: '#a68455', outs: '#ecd2a0', outsLow: '#dfc18b', outsInk: '#3a2414',
  screw: '#fcfaf7', screwLow: '#afaeae', control: '#fff6e5', controlLow: '#eed5a3', controlInk: '#3a2414', pad: '#ebd09d',
  padLow: '#cead77', padBeat: '#d8b982', lampDark: '#d3b27c', knobSkirt: '#7d5b40', knobSkirtLow: '#2a180c', knobCap: '#5b3e28',
  knobCapLow: '#24140a', knobTick: '#4f331d',
  // Displays
  screen: '#17100a', screenDeep: '#171009', screenSoft: '#1f160d', screenGreenBg: '#241a10', screenLine: '#3d2c1a',
  screenGrid: '#4a3620',
  // The rack
  rack: '#f7d9a0', rail: '#c98f4e', railLow: '#a86f35', rackBack: '#ffe3ae', rackHole: '#a87642',
};
