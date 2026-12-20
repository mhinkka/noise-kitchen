// General MIDI: the standard list of 128 instruments, its programs, in 16 families of 8. An instrument can carry the
// number of the program it stands for, so that a MIDI file knows what to play and so that it is found by that name.
//
// Programs are counted from 1, as in GM's own lists and on most keyboards. MIDI files count them from 0.

/** What an instrument stands for in General MIDI: a program, 1–128, or the drum kit, which has no number there. */
export type GmProgram = number | 'drums';

/** A family of programs: every one holds 8, so the first starts at 1, the second at 9, and so on. */
export interface GmFamily { name: string; programs: readonly string[] }

/** The 16 families, in the order of their numbers. */
export const GM_FAMILIES: readonly GmFamily[] = [
  { name: 'Piano', programs: ['Acoustic Grand Piano', 'Bright Acoustic Piano', 'Electric Grand Piano', 'Honky-tonk Piano', 'Electric Piano 1', 'Electric Piano 2', 'Harpsichord', 'Clavinet'] },
  { name: 'Chromatic percussion', programs: ['Celesta', 'Glockenspiel', 'Music Box', 'Vibraphone', 'Marimba', 'Xylophone', 'Tubular Bells', 'Dulcimer'] },
  { name: 'Organ', programs: ['Drawbar Organ', 'Percussive Organ', 'Rock Organ', 'Church Organ', 'Reed Organ', 'Accordion', 'Harmonica', 'Tango Accordion'] },
  { name: 'Guitar', programs: ['Acoustic Guitar (nylon)', 'Acoustic Guitar (steel)', 'Electric Guitar (jazz)', 'Electric Guitar (clean)', 'Electric Guitar (muted)', 'Overdriven Guitar', 'Distortion Guitar', 'Guitar Harmonics'] },
  { name: 'Bass', programs: ['Acoustic Bass', 'Electric Bass (finger)', 'Electric Bass (pick)', 'Fretless Bass', 'Slap Bass 1', 'Slap Bass 2', 'Synth Bass 1', 'Synth Bass 2'] },
  { name: 'Strings', programs: ['Violin', 'Viola', 'Cello', 'Contrabass', 'Tremolo Strings', 'Pizzicato Strings', 'Orchestral Harp', 'Timpani'] },
  { name: 'Ensemble', programs: ['String Ensemble 1', 'String Ensemble 2', 'Synth Strings 1', 'Synth Strings 2', 'Choir Aahs', 'Voice Oohs', 'Synth Voice', 'Orchestra Hit'] },
  { name: 'Brass', programs: ['Trumpet', 'Trombone', 'Tuba', 'Muted Trumpet', 'French Horn', 'Brass Section', 'Synth Brass 1', 'Synth Brass 2'] },
  { name: 'Reed', programs: ['Soprano Sax', 'Alto Sax', 'Tenor Sax', 'Baritone Sax', 'Oboe', 'English Horn', 'Bassoon', 'Clarinet'] },
  { name: 'Pipe', programs: ['Piccolo', 'Flute', 'Recorder', 'Pan Flute', 'Blown Bottle', 'Shakuhachi', 'Whistle', 'Ocarina'] },
  { name: 'Synth lead', programs: ['Lead 1 (square)', 'Lead 2 (sawtooth)', 'Lead 3 (calliope)', 'Lead 4 (chiff)', 'Lead 5 (charang)', 'Lead 6 (voice)', 'Lead 7 (fifths)', 'Lead 8 (bass + lead)'] },
  { name: 'Synth pad', programs: ['Pad 1 (new age)', 'Pad 2 (warm)', 'Pad 3 (polysynth)', 'Pad 4 (choir)', 'Pad 5 (bowed)', 'Pad 6 (metallic)', 'Pad 7 (halo)', 'Pad 8 (sweep)'] },
  { name: 'Synth effects', programs: ['FX 1 (rain)', 'FX 2 (soundtrack)', 'FX 3 (crystal)', 'FX 4 (atmosphere)', 'FX 5 (brightness)', 'FX 6 (goblins)', 'FX 7 (echoes)', 'FX 8 (sci-fi)'] },
  { name: 'Ethnic', programs: ['Sitar', 'Banjo', 'Shamisen', 'Koto', 'Kalimba', 'Bagpipe', 'Fiddle', 'Shanai'] },
  { name: 'Percussive', programs: ['Tinkle Bell', 'Agogo', 'Steel Drums', 'Woodblock', 'Taiko Drum', 'Melodic Tom', 'Synth Drum', 'Reverse Cymbal'] },
  { name: 'Sound effects', programs: ['Guitar Fret Noise', 'Breath Noise', 'Seashore', 'Bird Tweet', 'Telephone Ring', 'Helicopter', 'Applause', 'Gunshot'] },
];

/** How many programs a family holds. */
const FAMILY_SIZE = 8;
/** The note of the first drum of General MIDI's drum map; the others follow, a note for each. */
export const GM_FIRST_DRUM = 35;
/** The drums by name, from that note on. */
export const GM_DRUM_NAMES: readonly string[] = [
  'Acoustic Bass Drum', 'Bass Drum 1', 'Side Stick', 'Acoustic Snare', 'Hand Clap', 'Electric Snare', 'Low Floor Tom', 'Closed Hi-Hat',
  'High Floor Tom', 'Pedal Hi-Hat', 'Low Tom', 'Open Hi-Hat', 'Low-Mid Tom', 'Hi-Mid Tom', 'Crash Cymbal 1', 'High Tom', 'Ride Cymbal 1',
  'Chinese Cymbal', 'Ride Bell', 'Tambourine', 'Splash Cymbal', 'Cowbell', 'Crash Cymbal 2', 'Vibraslap', 'Ride Cymbal 2', 'High Bongo',
  'Low Bongo', 'Mute High Conga', 'Open High Conga', 'Low Conga', 'High Timbale', 'Low Timbale', 'High Agogo', 'Low Agogo', 'Cabasa', 'Maracas',
  'Short Whistle', 'Long Whistle', 'Short Guiro', 'Long Guiro', 'Claves', 'High Wood Block', 'Low Wood Block', 'Mute Cuica', 'Open Cuica',
  'Mute Triangle', 'Open Triangle',
];
/** The drum a note plays, or undefined for a note that has none. */
export const gmDrumName = (note: number): string | undefined => GM_DRUM_NAMES[note - GM_FIRST_DRUM];

/** The drum kit's name, and that of its group in lists. */
export const GM_DRUMS = 'Drum kit';

const PROGRAMS = GM_FAMILIES.flatMap(f => f.programs);

/** The program read back from a file, link or storage, or undefined when it is not one. */
export function tidyGm(x: unknown): GmProgram | undefined {
  return x === 'drums' || (typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= PROGRAMS.length) ? x : undefined;
}

/** The number of a family's program: family and its place in it, both counted from 0. */
export const gmNumber = (family: number, place: number) => family * FAMILY_SIZE + place + 1;

/** A program's name, such as "Violin". */
export const gmName = (g: GmProgram) => (g === 'drums' ? GM_DRUMS : PROGRAMS[g - 1]);

/** The name of the family a program is in; the drum kit is its own. */
export const gmFamily = (g: GmProgram) => (g === 'drums' ? GM_DRUMS : GM_FAMILIES[Math.floor((g - 1) / FAMILY_SIZE)].name);

/** A program as tooltips show it: "General MIDI 41 · Violin". */
export const gmLabel = (g: GmProgram) => (g === 'drums' ? `General MIDI · ${GM_DRUMS}` : `General MIDI ${g} · ${gmName(g)}`);

/** A program's place in lists: by number, the drum kit last. */
export const gmOrder = (g: GmProgram) => (g === 'drums' ? PROGRAMS.length + 1 : g);

/**
 * Whether a search for text is about program g: a number is the program's own and not a part of it, so that 4 does
 * not find 41; other text is a part of its name. "GM 41" and "General MIDI violin" work too.
 */
export function gmMatches(g: GmProgram | undefined, text: string): boolean {
  if (!g) return false;
  const q = text.trim().toLowerCase().replace(/^(general midi|gm|midi)(?![a-z])\s*/, '');
  return /^\d+$/.test(q) ? +q === g : gmName(g).toLowerCase().includes(q);
}

/** Programs that another family stands in for better than their own neighbours by number: from, to, and the program to take after. */
const LIKE: readonly [from: number, to: number, like: number][] = [
  [65, 72, 62], // reeds: brass
  [105, 112, 26], // plucked and other instruments of the world: a guitar
  [113, 115, 15], // small bells and steel drums: bells
  [121, 128, 99], // sound effects: a synth effect
];

/**
 * The program among some that comes nearest to one that is not there: in its own family if it can, else by number.
 * Undefined for drums, which nothing else can play, and when there are none.
 */
export function nearestGm(g: GmProgram, among: readonly GmProgram[]): GmProgram | undefined {
  if (among.includes(g)) return g;
  if (g === 'drums') return undefined;
  const to = LIKE.find(([a, b]) => g >= a && g <= b)?.[2] ?? g;
  const numbers = among.filter((x): x is number => x !== 'drums'), family = numbers.filter(n => gmFamily(n) === gmFamily(to));
  return (family.length ? family : numbers).reduce<number | undefined>((best, n) => (best === undefined || Math.abs(n - to) < Math.abs(best - to) ? n : best), undefined);
}
