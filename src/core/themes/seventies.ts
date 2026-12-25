// Seventies: walnut and cream with orange, as an old synthesizer with wooden sides.
import type { ThemeColors } from '../themes';
import { MIXED_COLORS } from './mixed';

/** The colours of Seventies. What is not here is as in Mixed. */
export const SEVENTIES_COLORS: ThemeColors = {
  ...MIXED_COLORS,
  // The app
  bg: '#241811', well: '#281a13', lane: '#2e1f16', bar: '#35231a', dialog: '#36241b', menu: '#3b271d', header: '#3f2b20',
  raised: '#452f23', lifted: '#4c3427', soft: '#543b2b', hover: '#5f4231', tip: '#1d130e', line: '#4f3729', edge: '#684935',
  edgeStrong: '#7e5b42', groove: '#937054', gap: '#0b0705', gridLine: '#5d4130', gridBeat: '#452f23', rowOut: '#211610',
  rowWhite: '#36241b', rowBlack: '#271a13', rowIn: '#412c21', outside: '#0b0705',
  // Text
  strong: '#fff9ec', ink: '#f5e7cf', inkSoft: '#e9d8bd', inkDim: '#dbc6a9', mute: '#cfb898', faint: '#bea182', ghost: '#a58163',
  shade: '#0b0705',
  // The accent
  accent: '#ee9a3a', accentInk: '#f5c186', accentPale: '#f8d5ae', accentBg: '#412a0f', accentBgSoft: '#33210c',
  accentDeep: '#5b3a15', accentEdge: '#8c5a21', accentLine: '#7e511d', onAccent: '#1f1005', onBright: '#0e0a03', subBg: '#2d2619',
  // Meanings
  onBg: '#252920', onFillBg: '#253520', dropBg: '#313526', recBg: '#511d17', recInk: '#ffafa9', badBg: '#392622', solo: '#8f7729',
  select: '#3d7ec7', infoBg: '#1e2d36', infoMid: '#283f4c', aiBg: '#39231a', aiDeep: '#2d1c14',
  // Clips
  clipBase: '#332219', clipInk: '#fff9ec',
  // Panels, their switches, lights and knobs
  panelTop: '#eadcbd', panelBottom: '#d9c79f', panelBright: '#fbf3de', panelInk: '#2a1b10', panelSoft: '#4b3523',
  panelMute: '#5c432e', panelFaint: '#a28e6e', panelSel: '#1450a6', frame: '#342219', outs: '#5d4130', outsLow: '#3f2b20',
  outsInk: '#f5e7cf', screw: '#f5f1e8', screwLow: '#a9a59f', control: '#684935', controlLow: '#39261d', pad: '#8c684e',
  padLow: '#4b3427', padBeat: '#a68264', lampDark: '#231710', knobSkirt: '#6b5443', knobSkirtLow: '#21160e', knobCap: '#33261c',
  knobCapLow: '#120b07', knobTick: '#664734', was: '#d34f00',
  // Displays
  screen: '#130d08', screenDeep: '#140e09', screenSoft: '#1c140d', screenGreenBg: '#241a10', screenLine: '#3d2c1c',
  screenGrid: '#4a3620', screenWave: '#ee9a3a', trace: '#ffc24d',
  // Keys
  keyDown: '#f5c186', keyDownLow: '#ee9a3a',
  // The rack
  rack: '#2b1d15', rail: '#8a5a34', railLow: '#5c381f', rackBack: '#2a1c14', rackHole: '#150d08',
  // Code
  codeComment: '#808792',
};
