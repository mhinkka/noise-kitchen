// High contrast: black, white and yellow with clear borders, for weak eyes, bright sun and projectors.
import type { ThemeColors } from '../themes';
import { DARK_COLORS } from './dark';

/** The colours of High contrast. What is not here is as in Dark. */
export const CONTRAST_COLORS: ThemeColors = {
  ...DARK_COLORS,
  // The app
  bg: '#000000', well: '#070707', lane: '#000000', bar: '#090909', dialog: '#0a0a0a', menu: '#101010', header: '#191919',
  raised: '#141414', lifted: '#1a1a1a', soft: '#242424', hover: '#383838', tip: '#040404', line: '#5f5f5f', edge: '#8a8a8a',
  edgeStrong: '#a0a0a0', groove: '#8c8c8c', gap: '#8c8c8c', gridLine: '#5c5c5c', gridBeat: '#333333', rowOut: '#000000',
  rowWhite: '#1a1a1a', rowBlack: '#000000', rowIn: '#262626',
  // Text
  ink: '#ffffff', inkSoft: '#f4f4f4', inkDim: '#e7e7e7', mute: '#dcdcdc', faint: '#cacaca', ghost: '#b0b0b0',
  // The accent
  accent: '#ffd400', accentInk: '#ffe562', accentPale: '#ffed96', accentBg: '#3d3300', accentBgSoft: '#2a2300',
  accentDeep: '#4d4000', accentEdge: '#ffd400', accentLine: '#c9a800', onAccent: '#000000', onBright: '#000000',
  caution: '#ffd400', subBg: '#221f15',
  // Meanings
  onBg: '#1a221c', onFillBg: '#1a2e1c', dropBg: '#262f22', rec: '#ff4a40', recBg: '#6b0000', badText: '#ff7163', badBg: '#2e1f1e',
  danger: '#a30f0f', dangerBg: '#7a0c0c', infoBg: '#132732', infoMid: '#1d3948', aiBg: '#2e1c15', aiDeep: '#221510',
  // Clips
  clipBase: '#000000',
  // Panels, their switches, lights and knobs
  panelTop: '#141414', panelBottom: '#000000', panelBright: '#3a3a3a', panelInk: '#ffffff', panelSoft: '#f0f0f0',
  panelMute: '#dcdcdc', panelFaint: '#b4b4b4', frame: '#a8a8a8', outs: '#2e2e2e', outsLow: '#1f1f1f', outsInk: '#ffffff',
  screw: '#797a7e', screwLow: '#3b3c40', control: '#3d3d3d', controlLow: '#1c1c1c', pad: '#4a4a4a', padLow: '#2a2a2a',
  padBeat: '#6a6a6a', lampDark: '#060606', lampEdge: '#a8a8a8', knobSkirt: '#b4b4b4', knobSkirtLow: '#5c5c5c', knobCap: '#2a2a2a',
  knobCapLow: '#000000', knobTick: '#ffffff',
  // Displays
  screen: '#000000', screenDeep: '#000000', screenSoft: '#080808', screenLine: '#5c5c5c', screenGrid: '#3f3f3f',
  screenInk: '#ffffff', screenDim: '#c8c8c8', screenWave: '#ffd400', trace: '#ffe14a',
  // Keys
  keyWhite: '#ffffff', keyWhiteLow: '#f0f0f0', keyBlack: '#1a1a1a', keyBlackLow: '#000000', keyLine: '#000000',
  keyMark: '#333333', keyBlackInk: '#e6e6e6', keyDown: '#ffe562', keyDownLow: '#ffd400',
  // The rack
  rack: '#000000', rail: '#8c8c8c', railLow: '#5c5c5c', rackBack: '#000000', rackHole: '#000000',
  // Code
  codeComment: '#949ba4',
};
