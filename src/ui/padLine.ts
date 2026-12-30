// The line at the left of a drum, in the colour that its pad on a MIDI controller lights up in: beside its name in the piano roll and in the
// list to choose drums from, and on its pad of KIT.
import type { CSSProperties } from 'react';
import { colorOf, drumLight } from '../core/padLights';

/** The colour of a drum, by its note. */
export const padColor = (drum: number): string => colorOf(drumLight(drum));

/** The colour of the left border of what stands for a drum, by its note; how wide it is, is up to the styles. */
export const padLine = (drum: number): CSSProperties => ({ borderLeftColor: padColor(drum) });
