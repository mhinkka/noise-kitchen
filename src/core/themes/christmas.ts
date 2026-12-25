// Christmas: dark fir green and gold, with cream panels. The bright red and green are in its decorations only, as on a button they would say something.
import type { ThemeColors } from '../themes';
import { MIXED_COLORS } from './mixed';

/** The colours of Christmas. What is not here is as in Mixed. */
export const CHRISTMAS_COLORS: ThemeColors = {
  ...MIXED_COLORS,
  // The app
  bg: '#0e2118', well: '#10251a', lane: '#132c1c', bar: '#16331f', dialog: '#173420', menu: '#193823', header: '#1b3c26',
  raised: '#1e412a', lifted: '#22462e', soft: '#274b33', hover: '#2d5239', tip: '#0b1b13', line: '#244830', edge: '#32583e',
  edgeStrong: '#446b50', groove: '#597e63', gap: '#030a06', gridLine: '#2c5138', gridBeat: '#1e412a', rowOut: '#0d1e16',
  rowWhite: '#173420', rowBlack: '#102419', rowIn: '#1c3d27', outside: '#030a06',
  // Text
  strong: '#fffdf6', ink: '#f7f1e1', inkSoft: '#dee0cf', inkDim: '#c2cdbb', mute: '#adc1ad', faint: '#90aa93', ghost: '#6a8d73',
  shade: '#030a06',
  // The accent
  accent: '#e9bf55', accentInk: '#f1d896', accentPale: '#f6e5b9', accentBg: '#463710', accentBgSoft: '#362b0d',
  accentDeep: '#614c17', accentEdge: '#977623', accentLine: '#876a20', onAccent: '#1d1504', caution: '#ffcf6b', subBg: '#252a1a',
  // Meanings
  onBg: '#1d2d22', onFillBg: '#1d3922', dropBg: '#293928', recBg: '#492119', recInk: '#ffafa9', badText: '#ff6b5c',
  badBg: '#312a23', infoBg: '#163137', infoMid: '#20434d', aiBg: '#31271b', aiDeep: '#252016',
  // Clips
  clipBase: '#15311e', clipInk: '#fffdf6',
  // Panels, their switches, lights and knobs
  panelTop: '#f8f1e2', panelBottom: '#e8dcc3', panelBright: '#fffdf6', panelInk: '#3a1210', panelSoft: '#5b2b25',
  panelMute: '#6b4238', panelFaint: '#a89684', frame: '#15321e', outs: '#2c5138', outsLow: '#1b3c26', outsInk: '#f7f1e1',
  screw: '#f9f7f3', screwLow: '#adabaa', control: '#32583e', controlLow: '#183722', pad: '#51785c', padLow: '#22462e',
  padBeat: '#6c8e74', lampDark: '#0d2017', knobSkirt: '#557b60', knobSkirtLow: '#11271a', knobCap: '#32583e',
  knobCapLow: '#0b1b13', knobTick: '#5a2a24',
  // Displays
  screen: '#08140d', screenDeep: '#0a1610', screenSoft: '#0f1f16', screenGrid: '#24503a', screenWave: '#e9bf55', trace: '#ffd76a',
  // Keys
  keyDown: '#f1d896', keyDownLow: '#e9bf55',
  // The rack
  rack: '#11291b', rail: '#6a7a5c', railLow: '#2c4a33', rackBack: '#12291c', rackHole: '#0c1d15',
  // Code
  codeComment: '#828a94',
};
