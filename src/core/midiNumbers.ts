// The numbers that MIDI gives to controllers and channels, for reading files and writing them.

/** The controllers that matter here. setting chooses which setting data then changes; other is for settings of single makers. */
export const MIDI = {
  modulation: 1, data: 6, volume: 7, pan: 10, expression: 11, dataFine: 38, sustain: 64, otherFine: 98, other: 99, settingFine: 100, setting: 101,
} as const;
/** The channel General MIDI keeps for drums, counted from 0. */
export const DRUM_CHANNEL = 9;
/** The highest value of a controller, the volume a channel starts with, and the middle of its pan. */
export const FULL = 127, USUAL_VOLUME = 100, MIDDLE = 64;
