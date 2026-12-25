// Dark: Mixed with dark module panels.
import type { ThemeColors } from '../themes';
import { MIXED_COLORS } from './mixed';

/** The colours of Dark: those of Mixed but for the panels, and the switches, knobs and marks on them, which are lighter to stand out. */
export const DARK_COLORS: ThemeColors = {
  ...MIXED_COLORS,
  panelTop: '#34363c', panelBottom: '#282a2f', panelBright: '#5a5d65', panelInk: '#ecebe6', panelSoft: '#d2d4da', panelMute: '#b3b5bc',
  panelFaint: '#7d8088', panelSel: '#8ec2ff', frame: '#0c0d0f', outs: '#1b1c1f', outsLow: '#121315', screw: '#a4a6ac', screwLow: '#4b4d53',
  control: '#565860', controlLow: '#33353b', pad: '#6c6e76', padLow: '#3d3f46', padBeat: '#868892',
  knobSkirt: '#74767e', knobSkirtLow: '#1c1d20', knobCap: '#50525a', knobCapLow: '#1a1b1e', knobTick: '#a3a5ac', was: '#ff7a1f',
  recInk: '#ffcfc8', jackEdge: '#3a3b40',
};
