// Mixed: the app as it has always looked, dark with pale module panels. Its list of colours is also the list of names every theme fills in.

/** The colours of Mixed, by what each is for. A name ends in Low where it is the lower end of a gradient, Ink where it is text, Bg where it lies under text. */
export const MIXED_COLORS = {
  // The app: surfaces, from the deepest to the one under the pointer
  bg: '#121214', well: '#141416', lane: '#17181a', bar: '#1b1c1f', dialog: '#1c1d20', menu: '#1f2024', header: '#222327',
  raised: '#26272b', lifted: '#2a2b30', soft: '#2f3035', hover: '#34363c', tip: '#0d0d0f',
  // The app: lines and borders. gap is the line between regions, groove the track of a slider. row… are the rows of the piano roll, outside what lies beyond a clip
  line: '#2c2d31', edge: '#3a3b40', edgeStrong: '#4a4b52', groove: '#5c5d64', gap: '#000000', gridLine: '#34353b',
  gridBeat: '#26272b', rowOut: '#0f1012', rowWhite: '#1c1d20', rowBlack: '#131416', rowIn: '#232428', rowRoot: '#8a7340',
  outside: '#000000',
  // The app: text, from the strongest to the faintest. onFill is text on a filled button, onBright (below) on a bright yellow one; shade lies behind small labels over clips
  strong: '#ffffff', ink: '#ecebe6', inkSoft: '#d2d4da', inkDim: '#b9b9c0', mute: '#a3a3aa', faint: '#8a8d96',
  ghost: '#6a6c73', onFill: '#ffffff', shade: '#000000',
  // The accent: what is chosen, open or to be done
  accent: '#f2b134', accentInk: '#ffd27a', accentPale: '#ffe2a6', accentBg: '#3a3016', accentBgSoft: '#2a2314',
  accentDeep: '#5a4515', accentEdge: '#8a6a22', accentLine: '#6a5730', onAccent: '#1b1406', onBright: '#1b1406',
  caution: '#ffb547', amber: '#e3a340', sub: '#d9b44a', subBg: '#2a2618', subInk: '#f3e5bf', subSoft: '#d9c38c',
  cream: '#d8cdb4',
  // Meanings: on, playing, good. on is a light, onText the same as text or a thin line on the app
  on: '#7dff7a', onText: '#7dff7a', onInk: '#9dffb0', onSoft: '#9fd4ad', onBg: '#1f2a22', onFillBg: '#1f3a22',
  onMid: '#2f6440', onEdge: '#4b8a4f', onLit: '#0b2b0a', good: '#3fb950', goodInk: '#64d272', drop: '#8fc866',
  dropBg: '#2f3b2a',
  // Meanings: recording, muted, too loud, wrong
  rec: '#ff3b30', recBg: '#5a1a16', recInk: '#ff8a80', bad: '#ff5a4a', badText: '#ff5a4a', badInk: '#ff928a',
  badPale: '#ffc2b8', badEdge: '#ff6b5e', badBg: '#3a2624', hot: '#e8423f', danger: '#cc3333', dangerBg: '#7a1f1f',
  // Meanings: warnings, solo, focus and what is selected
  warn: '#ffb02e', solo: '#ffd54a', soloText: '#ffd54a', focus: '#3d8bfd', focusInk: '#7fb2ff', select: '#4ea1ff',
  link: '#7cc4ff',
  // Marks on the ruler, sends and frozen tracks
  info: '#57c7ff', infoInk: '#9fc7ff', infoPale: '#c4eaff', infoBg: '#16303f', infoMid: '#23485c', infoEdge: '#2f6580',
  infoLine: '#3b7089', frost: '#9fdcff', meter: '#b48cff', meterInk: '#dccbff', key: '#6fd08c', keyInk: '#c4f0d0',
  // The assistant
  ai: '#d97757', aiInk: '#ffb89a', aiPale: '#ffd2bf', aiBg: '#3a2219', aiDeep: '#2a1912',
  // Clips: mixed with the colour of their track
  clipBase: '#1a1b1e', clipInk: '#ffffff',
  // Panels of modules
  panelTop: '#ecebe6', panelBottom: '#d6d3ca', panelBright: '#ffffff', panelInk: '#1b1b1d', panelSoft: '#3a3b40',
  panelMute: '#555555', panelFaint: '#9a9ca3', panelSel: '#1659b8', frame: '#1b1b1d', outs: '#34353a', outsLow: '#222327',
  outsInk: '#f2f2f2', screw: '#fafafa', screwLow: '#8d8d92',
  // Buttons and switches on panels
  control: '#3a3b40', controlLow: '#1e1f22', controlInk: '#ffffff', pad: '#56575c', padLow: '#2a2b2f', padBeat: '#6c6d73',
  gateOn: '#5fe0cf', gateOnLow: '#2a9c8e', stepOn: '#ffb07a', stepOnLow: '#d9602a', sceneOn: '#8fe3ff', sceneOnLow: '#2a8fc4',
  sceneInk: '#08222f', sceneB: '#c77dff', play: '#ff8a5c', playDim: '#4a2b20',
  // Lights that are off, and those of voltages above and below zero
  lampOff: '#2c5651', lampDark: '#111111', lampDim: '#5a3a10', lampEdge: '#000000', ledUp: '#5dff6a', ledDown: '#ff4a3d',
  // Knobs and jacks. was marks where a knob stood in the original
  knobSkirt: '#5a5a5e', knobSkirtLow: '#151517', knobCap: '#3b3b3f', knobCapLow: '#0d0d0e', knobTick: '#3a3a3a',
  was: '#f05a00', jackNut: '#f4f4f4', jackNutMid: '#a9a9ad', jackNutLow: '#6d6d72', jackHole: '#1a1a1a', jackEdge: '#555555',
  jackRing: '#999999',
  // Displays, which are dark in every theme (docs/themes-plan.md, decision 1)
  screen: '#0b1210', screenDeep: '#0d0e12', screenSoft: '#11151a', screenGreenBg: '#122019', screenAmberBg: '#21180f',
  screenHover: '#1d242c', screenOn: '#2b3a4a', screenLine: '#223333', screenGrid: '#1f3a33', screenShade: '#080a0c',
  screenBright: '#ffffff', screenInk: '#c9d2dc', screenDim: '#8b96a3', screenGreen: '#7dcf9a', screenAmber: '#e0a565',
  screenGold: '#ffd27a', screenRed: '#ff8a80', screenBlue: '#5ab8ff', screenWave: '#f2b134', trace: '#ffd54a',
  traceB: '#43e0ff', traceC: '#ff6b5a',
  // Keys, of KEYS and the piano roll alike
  keyWhite: '#f7f7f2', keyWhiteLow: '#e3e1d8', keyBlack: '#2c2c30', keyBlackLow: '#0b0b0c', keyLine: '#9a9a96',
  keyMark: '#6a6a6a', keyCap: '#33343a', keyBlackInk: '#b9b9bf', keyBed: '#111111', keyDown: '#ffd27a', keyDownLow: '#f2b134',
  keyBlackDown: '#b37617', keyBlackDownLow: '#7a4b05', keyOff: '#8f918c', keyOffLow: '#6d6f6a', keyNow: '#5d5f69',
  keyNowLow: '#3a3c44', keyPlay: '#9fd1ff', keyPlayLow: '#4a9cff',
  // The rack
  rack: '#161618', rail: '#4a4b50', railLow: '#2d2e32', rackBack: '#1c1d20', rackHole: '#0f0f11',
  // Code
  codeComment: '#7d8590', codeString: '#9ad27a', codeNumber: '#e59a6b', codeName: '#8cc4ff', codeCall: '#d7b6ff',
  codeType: '#f7d87c',
};
