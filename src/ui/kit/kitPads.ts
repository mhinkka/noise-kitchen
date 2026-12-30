// What the pads on the panel of KIT say: names in the few letters a pad has room for. Their order is that of DRUMS_BY_KIND (core/drumKinds.ts).

/** What a pad says, by the drum that is heard. */
export const PAD_LABELS: Readonly<Record<number, string>> = {
  35: 'Kick acou.', 36: 'Kick 1',
  37: 'Side stick', 38: 'Snare acou.', 39: 'Clap', 40: 'Snare elec.',
  42: 'Hat closed', 44: 'Hat pedal', 46: 'Hat open',
  41: 'Floor low', 43: 'Floor high', 45: 'Tom low', 47: 'Tom low-mid', 48: 'Tom hi-mid', 50: 'Tom high',
  49: 'Crash 1', 51: 'Ride 1', 52: 'China', 53: 'Ride bell', 55: 'Splash', 57: 'Crash 2', 59: 'Ride 2',
  54: 'Tambourine', 56: 'Cowbell', 58: 'Vibraslap', 60: 'Bongo high', 61: 'Bongo low', 62: 'Conga mute', 63: 'Conga open', 64: 'Conga low',
  65: 'Timbale hi', 66: 'Timbale lo', 67: 'Agogo high', 68: 'Agogo low', 69: 'Cabasa', 70: 'Maracas', 71: 'Whistle sh', 72: 'Whistle lg',
  73: 'Guiro short', 74: 'Guiro long', 75: 'Claves', 76: 'Wood high', 77: 'Wood low', 78: 'Cuica mute', 79: 'Cuica open', 80: 'Triang mute', 81: 'Triang open',
};
