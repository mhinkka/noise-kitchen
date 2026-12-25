// Light: white and near white, with a dark amber accent. Displays stay dark, as those of real devices are (docs/themes-plan.md, decision 1).
import type { ThemeColors } from '../themes';
import { MIXED_COLORS } from './mixed';

/** The colours of Light. Displays, keys and lights that are off are those of Mixed. */
export const LIGHT_COLORS: ThemeColors = {
  ...MIXED_COLORS,
  // The app
  bg: '#f1f1ee', well: '#ffffff', lane: '#f8f8f6', bar: '#ffffff', dialog: '#fbfbf9', menu: '#ffffff', header: '#f1f1ee',
  raised: '#f3f3f0', lifted: '#eaeae6', soft: '#e6e6e1', hover: '#dfe2e7', tip: '#ffffff',
  line: '#dcdcd7', edge: '#bfc1c6', edgeStrong: '#9ea1a8', groove: '#b3b6bc', gap: '#c6c8cc', gridLine: '#d8d9d6',
  gridBeat: '#e8e8e4', rowOut: '#dcdcd8', rowWhite: '#fbfbf9', rowBlack: '#efefeb', rowIn: '#fbfbf9', rowRoot: '#c39a3c', outside: '#a4a7ad',
  strong: '#0b0c0f', ink: '#1d1e22', inkSoft: '#33353b', inkDim: '#4a4c54', mute: '#5a5c64', faint: '#65676f',
  ghost: '#7b7e86', shade: '#ffffff',
  accent: '#9a5b00', accentInk: '#7d4900', accentPale: '#5f3700', accentBg: '#fbe8c6', accentBgSoft: '#fdf4e1',
  accentDeep: '#f2d49c', accentEdge: '#c08a35', accentLine: '#d6b67c', onAccent: '#ffffff', caution: '#b85f00',
  sub: '#a87f10', subBg: '#fbf3d6', subInk: '#4a3a08', subSoft: '#6e5812', cream: '#8a7f66',
  // Meanings
  on: '#2ecb4c', onText: '#116a32', onInk: '#14652f', onSoft: '#1f6b3a', onBg: '#e4f5e7', onFillBg: '#cdebd2', onMid: '#a5d9b1',
  onEdge: '#3f9a58', onLit: '#04260b', good: '#2da44e', goodInk: '#187536', drop: '#4f9a2c', dropBg: '#e6f3dc',
  rec: '#e5251b', recBg: '#fbd7d3', recInk: '#b3261e', bad: '#e8402f', badText: '#c02617', badInk: '#b3261e', badPale: '#8f1d16',
  badEdge: '#cf4236', badBg: '#fbe4e1', hot: '#d93a36', danger: '#c62828', dangerBg: '#c62828',
  warn: '#b86e00', solo: '#a87c00', soloText: '#806000', focus: '#1f6fe5', focusInk: '#1d5fc4', select: '#1f7ae0', link: '#0b62c4',
  info: '#1487c9', infoInk: '#1d5c9e', infoPale: '#0b4f7a', infoBg: '#e0f0f8', infoMid: '#c5e2f0', infoEdge: '#7fb4d0',
  infoLine: '#8db9d6', frost: '#0f5f85', meter: '#8050d8', meterInk: '#5b2fb0', key: '#2f9a54', keyInk: '#1c6637',
  ai: '#c2613f', aiInk: '#9a4120', aiPale: '#7a3115', aiBg: '#fbe6dc', aiDeep: '#fdf1ea',
  clipBase: '#ffffff', clipInk: '#16181c',
  // Panels, their switches and jacks
  panelTop: '#ffffff', panelBottom: '#ecebe6', frame: '#8b8e95', outs: '#d6d8dc', outsLow: '#c3c6cc', outsInk: '#1b1b1d',
  control: '#fdfdfd', controlLow: '#d9dbdf', controlInk: '#1b1b1d', pad: '#d3d6db', padLow: '#aeb2ba', padBeat: '#b9bdc6',
  lampOff: '#9fb8b3', lampDark: '#b4b7bd', lampDim: '#cdb98f', lampEdge: '#7f828a',
  // The rack
  rack: '#dcddda', rail: '#c9cbce', railLow: '#b2b4b9', rackBack: '#d2d4d6', rackHole: '#8f9299',
  // Code
  codeComment: '#626a73', codeString: '#3a7319', codeNumber: '#a3440c', codeName: '#0b5cb8', codeCall: '#6f3cc4', codeType: '#765500',
};
