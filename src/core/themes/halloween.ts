// Halloween: a night of near black violet, lit by pumpkins.
import type { ThemeColors } from '../themes';
import { DARK_COLORS } from './dark';

/** The colours of Halloween. What is not here is as in Dark. */
export const HALLOWEEN_COLORS: ThemeColors = {
  ...DARK_COLORS,
  // The app
  bg: '#120c17', well: '#150e1b', lane: '#1a1122', bar: '#1f1529', dialog: '#20162a', menu: '#23182e', header: '#261a32',
  raised: '#2a1d37', lifted: '#2f223e', soft: '#362746', hover: '#3e2e50', tip: '#0f0a13', line: '#322441', edge: '#453459',
  edgeStrong: '#59466f', groove: '#6e5a83', gap: '#050308', gridLine: '#3d2d4f', gridBeat: '#2a1d37', rowOut: '#100b15',
  rowWhite: '#20162a', rowBlack: '#140e1a', rowIn: '#271b33', outside: '#050308',
  // Text
  strong: '#fffaf2', ink: '#f4e9dc', inkSoft: '#dfd2d3', inkDim: '#c8b8c9', mute: '#b4a3c0', faint: '#9e8cae', ghost: '#7f6a94',
  shade: '#050308',
  // The accent
  accent: '#ff8f2a', accentInk: '#ffba7c', accentPale: '#ffd1a7', accentBg: '#41270f', accentBgSoft: '#331e0c',
  accentDeep: '#5b3615', accentEdge: '#8d5421', accentLine: '#7e4b1e', onAccent: '#241002', caution: '#ffb347', subBg: '#28221d',
  // Meanings
  on: '#a6ff4d', onText: '#a6ff4d', onInk: '#c4ff8c', onBg: '#1f2524', onFillBg: '#1f3124', onLit: '#14260a', dropBg: '#2b322a',
  recBg: '#4c191b', badBg: '#342226', infoBg: '#192a3a', infoMid: '#223c50', aiBg: '#341f1d', aiDeep: '#281818',
  // Clips
  clipBase: '#1e1427', clipInk: '#fffaf2',
  // Panels, their switches, lights and knobs
  panelTop: '#30263a', panelBottom: '#1f1728', panelBright: '#5b4a6c', panelInk: '#f4e9dc', panelSoft: '#dccfdc',
  panelMute: '#c0b0cc', panelFaint: '#8d7c9c', frame: '#0e0913', outs: '#1f1529', outsLow: '#130d19', outsInk: '#f4e9dc',
  screw: '#81808a', screwLow: '#43414c', control: '#68547d', controlLow: '#3d2d4e', pad: '#816c96', padLow: '#4a385e',
  padBeat: '#9a87ab', lampDark: '#110c16', knobSkirt: '#89749c', knobSkirtLow: '#20162a', knobCap: '#614d76',
  knobCapLow: '#1e1427', knobTick: '#b5a4c1',
  // Displays
  screen: '#0d0812', screenDeep: '#0f0a15', screenSoft: '#150e1d', screenGreenBg: '#1c1428', screenLine: '#33264a',
  screenGrid: '#3a2a50', screenWave: '#ff8f2a', trace: '#ff9f45', traceB: '#a6ff4d',
  // Keys
  keyDown: '#ffba7c', keyDownLow: '#ff8f2a',
  // The rack
  rack: '#17101f', rail: '#4f3d63', railLow: '#2d2140', rackBack: '#171021', rackHole: '#100b15',
};
