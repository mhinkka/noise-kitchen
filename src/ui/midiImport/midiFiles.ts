// Telling MIDI files from others, by name or by the type the browser gives. That type comes from the system and differs: Windows calls a
// .mid file audio/mid, others audio/midi or audio/x-midi, and some say nothing.

/** The endings of MIDI file names. */
const ENDINGS = ['mid', 'midi', 'kar', 'rmi'];
const NAME = new RegExp(`\\.(${ENDINGS.join('|')})$`, 'i'), TYPE = /^audio\/(x-|sp-)?midi?$/i;

/** What to ask the browser's file dialog for. */
export const MIDI_ACCEPT = [...ENDINGS.map(e => `.${e}`), 'audio/midi', 'audio/x-midi', 'audio/mid'].join(',');

/** The same for tracker files besides. */
export const MUSIC_ACCEPT = `${MIDI_ACCEPT},.mod,.xm,.s3m,.nst,.stk,.m15,.ust`;

/** Whether a file is a MIDI file, which browsers count as audio but cannot play. */
export const isMidiFile = (f: Pick<File, 'name' | 'type'>) => NAME.test(f.name) || TYPE.test(f.type);
