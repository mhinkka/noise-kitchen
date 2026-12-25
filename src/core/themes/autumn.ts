// Misty Autumn: the grays of fog, with a little muted rust.
import type { ThemeColors } from '../themes';
import { LIGHT_COLORS } from './light';

/** The colours of Misty Autumn. What is not here is as in Light. */
export const AUTUMN_COLORS: ThemeColors = {
  ...LIGHT_COLORS,
  // The app
  bg: '#d3d6d4', well: '#dfe1df', lane: '#d4d6d4', bar: '#dfe1df', dialog: '#d7d9d7', menu: '#dfe1df', header: '#cccfcd',
  raised: '#ced1cf', lifted: '#c5c8c6', soft: '#c1c4c2', hover: '#bec1bf', tip: '#dfe1df', line: '#b9bcba', edge: '#a3a6a4',
  edgeStrong: '#878a88', groove: '#999c9a', gap: '#a9acaa', gridLine: '#b7bab8', gridBeat: '#c3c6c4', rowOut: '#b9bcba',
  rowWhite: '#d7d9d7', rowBlack: '#cacdcb', rowIn: '#d7d9d7', outside: '#8d908e',
  // Text
  strong: '#1d1e1e', ink: '#292a2a', inkSoft: '#323433', inkDim: '#3b3d3c', mute: '#444645', faint: '#4b4d4c', ghost: '#676a68',
  shade: '#dfe1df',
  // The accent
  accent: '#84400f', accentInk: '#6b340c', accentPale: '#512709', accentBg: '#d9c0aa', accentBgSoft: '#d3c8bd',
  accentDeep: '#cfae92', accentEdge: '#c26c2e', accentLine: '#de9e71', onBright: '#000000', caution: '#7a3a0c', subBg: '#f2edd6',
  subSoft: '#655111',
  // Meanings
  onText: '#106630', onSoft: '#1e6939', onBg: '#e1eee3', onFillBg: '#d0e7d3', goodInk: '#10602a', dropBg: '#e2eddb',
  recBg: '#f2d8d4', recInk: '#8f1e18', bad: '#da3c2c', badText: '#b12315', badInk: '#a8241c', badBg: '#f2e1df', warn: '#a86500',
  solo: '#967000', soloText: '#735600', focusInk: '#174ea3', select: '#1a65b9', link: '#0a5ab4', info: '#127cb9',
  infoInk: '#174d86', infoBg: '#deeaf0', infoMid: '#cae0ea', key: '#288448', aiBg: '#f2e3db', aiDeep: '#f4ebe5',
  // Clips
  clipBase: '#dfe1df', clipInk: '#252626',
  // Panels, their switches, lights and knobs
  panelTop: '#e6e7e4', panelBottom: '#d0d2cf', panelBright: '#e6e7e4', panelInk: '#292a2a', panelSoft: '#3d3f3e',
  panelMute: '#424443', panelFaint: '#8b8e8c', panelSel: '#1555b1', frame: '#767977', outs: '#b6b9b7', outsLow: '#a7aaa8',
  outsInk: '#292a2a', screw: '#f4f4f3', screwLow: '#a8a8ab', control: '#dbdddb', controlLow: '#b9bcba', controlInk: '#292a2a',
  pad: '#b4b7b5', padLow: '#969997', padBeat: '#9fa2a0', lampDark: '#9a9d9b', knobSkirt: '#6a6d6b', knobSkirtLow: '#1c1d1d',
  knobCap: '#474a49', knobCapLow: '#161717', knobTick: '#343635', was: '#e25500',
  // Displays
  screen: '#111413', screenDeep: '#121514', screenSoft: '#191c1b', screenGreenBg: '#1d2321', screenLine: '#333836',
  screenGrid: '#3a403d', screenWave: '#d99a66', trace: '#e0b080',
  // The rack
  rack: '#bcbfbd', rail: '#8a8d8b', railLow: '#6c6f6d', rackBack: '#c3c6c4', rackHole: '#656866',
  // Code
  codeComment: '#5c646c', codeString: '#386e18',
};
