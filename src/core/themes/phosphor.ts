// Phosphor: green on black, as an old computer screen.
import type { ThemeColors } from '../themes';
import { DARK_COLORS } from './dark';

/** The colours of Phosphor. What records, is wrong or is selected keeps colours of its own, as they say something. What is not here is as in Dark. */
export const PHOSPHOR_COLORS: ThemeColors = {
  ...DARK_COLORS,
  // The app
  bg: '#050a06', well: '#060c07', lane: '#08100a', bar: '#0a140c', dialog: '#0b150d', menu: '#0d1a11', header: '#0f1e14',
  raised: '#112419', lifted: '#142b1d', soft: '#173421', hover: '#1b3f26', tip: '#040805', line: '#152f1e', edge: '#1f492a',
  edgeStrong: '#2b6139', groove: '#367847', gap: '#010301', gridLine: '#1b3e25', gridBeat: '#112419', rowOut: '#050905',
  rowWhite: '#0b150d', rowBlack: '#060c07', rowIn: '#0f2015', outside: '#010301',
  // Text
  strong: '#e4ffe8', ink: '#b9ffc4', inkSoft: '#a3ecb0', inkDim: '#8ad79a', mute: '#75c587', faint: '#5fad71', ghost: '#3f8a52',
  shade: '#010301',
  // The accent
  accent: '#5dff7f', accentInk: '#9bffb0', accentPale: '#bcffca', accentBg: '#10401c', accentBgSoft: '#0c2b14',
  accentDeep: '#17572a', accentEdge: '#2f9a4a', accentLine: '#23943a', onAccent: '#021005', caution: '#ffd24a', subBg: '#222215',
  // Meanings
  on: '#5dff7f', onText: '#5dff7f', onBg: '#1a251d', onFillBg: '#1a311d', dropBg: '#263223', recBg: '#461914', badBg: '#2e221e',
  infoBg: '#132933', infoMid: '#1d3b48', aiBg: '#2e1f16', aiDeep: '#221811',
  // Clips
  clipBase: '#0a130b', clipInk: '#e4ffe8',
  // Panels, their switches, lights and knobs
  panelTop: '#0f1f13', panelBottom: '#09130b', panelBright: '#23502f', panelInk: '#b9ffc4', panelSoft: '#9be8ab',
  panelMute: '#7fce90', panelFaint: '#4f9a61', frame: '#1f4a2b', outs: '#0a140c', outsLow: '#050b07', outsInk: '#b9ffc4',
  screw: '#777e7e', screwLow: '#393f40', control: '#1f4a2b', controlLow: '#0e2314', pad: '#2b6039', padLow: '#153a20',
  padBeat: '#3a7549', lampDark: '#050a06', knobSkirt: '#49955c', knobSkirtLow: '#0b150d', knobCap: '#2f693f',
  knobCapLow: '#0a130b', knobTick: '#74c486',
  // Displays
  screen: '#020703', screenDeep: '#030804', screenSoft: '#050d07', screenGreenBg: '#07180c', screenLine: '#123820',
  screenGrid: '#164526', screenInk: '#b9ffc4', screenDim: '#74c486', screenGreen: '#5dff7f', screenWave: '#5dff7f',
  trace: '#5dff7f', traceB: '#ffc24a', traceC: '#7fd8ff',
  // Keys
  keyWhite: '#c9f2d0', keyWhiteLow: '#a9d9b3', keyBlack: '#12251a', keyBlackLow: '#050a06', keyDown: '#9bffb0',
  keyDownLow: '#5dff7f',
  // The rack
  rack: '#070e09', rail: '#1f4a2b', railLow: '#10291a', rackBack: '#071009', rackHole: '#040905',
  // Code
  codeComment: '#5fa870',
};
