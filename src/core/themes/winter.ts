// Winter day: snow, ice and a pale sun, with dark blue text.
import type { ThemeColors } from '../themes';
import { LIGHT_COLORS } from './light';

/** The colours of Winter day. What is not here is as in Light. */
export const WINTER_COLORS: ThemeColors = {
  ...LIGHT_COLORS,
  // The app
  bg: '#e0ebf5', well: '#f6faff', lane: '#ebf3fa', bar: '#f6faff', dialog: '#f0f7fc', menu: '#f6faff', header: '#e0ebf5',
  raised: '#e3edf6', lifted: '#d9e5f1', soft: '#d5e3ef', hover: '#d1e0ec', tip: '#f6faff', line: '#ccdbe9', edge: '#b2c5d8',
  edgeStrong: '#8fa4ba', groove: '#a6bace', gap: '#b9cbdc', gridLine: '#c9d9e7', gridBeat: '#d7e4f0', rowOut: '#ccdbe9',
  rowWhite: '#f0f7fc', rowBlack: '#dee9f3', rowIn: '#f0f7fc', outside: '#96abc1',
  // Text
  strong: '#0d1b2a', ink: '#14263a', inkSoft: '#24384d', inkDim: '#33495f', mute: '#40566c', faint: '#4b6078', ghost: '#687d94',
  shade: '#f6faff',
  // The accent
  accent: '#155f9e', accentInk: '#114d80', accentPale: '#0d3b61', accentBg: '#d1e4f4', accentBgSoft: '#e7f1f9',
  accentDeep: '#abceeb', accentEdge: '#378ad0', accentLine: '#7db3e1', caution: '#155f9e', subBg: '#f8f4e0',
  // Meanings
  onBg: '#e7f6ec', onFillBg: '#d6eedd', dropBg: '#e9f4e4', recBg: '#f8dfdd', badBg: '#f8e9e8', select: '#1e75d7',
  infoBg: '#e4f2f9', infoMid: '#d0e7f3', key: '#2e9752', aiBg: '#f8eae4', aiDeep: '#faf3ef',
  // Clips
  clipBase: '#f6faff', clipInk: '#122235',
  // Panels, their switches, lights and knobs
  panelTop: '#fbfdff', panelBottom: '#dce8f2', panelBright: '#fbfdff', panelInk: '#14263a', panelSoft: '#2d4258',
  panelMute: '#40566c', panelFaint: '#8499ae', frame: '#7a8fa5', outs: '#c9d8e7', outsLow: '#b7c9db', outsInk: '#14263a',
  screw: '#fafbfc', screwLow: '#aeafb3', control: '#f3f8fe', controlLow: '#ccdbe8', controlInk: '#14263a', pad: '#c7d6e5',
  padLow: '#a2b6ca', padBeat: '#adc1d4', lampDark: '#a7bbcf', knobSkirt: '#54687d', knobSkirtLow: '#101c29', knobCap: '#33475c',
  knobCapLow: '#0e1925', knobTick: '#273b51',
  // Displays
  screen: '#07121c', screenDeep: '#081420', screenSoft: '#0d1b29', screenGreenBg: '#0f2432', screenLine: '#1c3850',
  screenGrid: '#1f425c', screenWave: '#7fd0ff', trace: '#8fd8ff', traceB: '#ffd54a',
  // The rack
  rack: '#c4d7e8', rail: '#a9c1d8', railLow: '#8aa6c0', rackBack: '#c9dcec', rackHole: '#7591ac',
};
