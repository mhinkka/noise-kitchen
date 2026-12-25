// MULTI: an instrument made of several samples, each for its own notes, with loops that start after the attack, and envelopes.
import { MultiAudio, NO_FADE } from '../audio/multiAudio';
import { moduleColor } from '../core/moduleGroups';
import { MAX_ZONES } from '../core/multi';
import { MAX_POINTS } from '../core/envelope';
import { param, port, sec } from '../core/params';
import type { ModuleSpec } from '../core/types';

const multi: ModuleSpec = {
  def: {
    type: 'multi', name: 'MULTI', full: 'Multi-sample player', hp: 32, color: moduleColor('multi'), poly: true,
    params: [
      param('pitch', 'Pitch', -24, 24, 0, { fmt: v => (v > 0.05 ? '+' : '') + v.toFixed(1) + ' st' }),
      param('rel', 'Release', 0.005, NO_FADE, 0.1, { exp: true, fmt: v => (v >= NO_FADE ? 'No fade' : sec(v)) }),
      param('level', 'Level', 0, 1, 0.8),
    ],
    inputs: [port('gate', 'Gate', 'gate'), port('voct', 'V/Oct', 'cv'), port('vel', 'Vel', 'cv'), port('start', 'Start', 'cv')],
    outputs: [port('l', 'L'), port('r', 'R')],
  },
  doc: {
    purpose: 'Plays an instrument made of several samples, each for its own notes.',
    about: `Plays up to ${MAX_ZONES} recorded sounds as one instrument. Each sample has the notes it plays for, so a piano can have a recording for every octave, or a drum kit a drum on every key. A sample can repeat a part of itself while a note is held, after its attack has played once, and volume and pan can follow envelopes that you draw.`,
    params: {
      pitch: 'Transposes the instrument up to two octaves either way. Which sample a key plays stays the same.',
      rel: 'How long a note takes to fade out after the key is let go. All the way up it does not fade: a volume envelope that ends in silence then shapes the end alone.',
      level: 'Output volume.',
    },
    inputs: {
      gate: 'Starts a note on every rising gate, and lets it go when the gate falls. It takes a polyphonic cable, such as KEYS P Gate, for chords.',
      voct: 'The pitch, 1 volt per octave. As a note starts, it also chooses the sample. Bends after that move the pitch only.',
      vel: 'How loud the notes are, from silence at 0 V to full at 10 V. Patch KEYS P Vel here. Without a cable they are at full volume.',
      start: 'Where in the sample a note begins, read as it starts: 0 V is its beginning, 5 V halfway. Patch KEYS Mod here to choose it with the modulation lane of a clip.',
    },
    outputs: { l: 'The left side of the sound. Patch it into AUDIO L.', r: 'The right side of the sound. Patch it into AUDIO R.' },
    usage: [
      'Patch KEYS P V/O into V/Oct, P Gate into Gate and P Vel into Vel, then L and R into AUDIO L and R.',
      'Choose Add a sample, or press Load files, or drop audio files on the panel. Files with a note in their name, such as “Piano C3.wav”, go to that note, and each sample covers the keys halfway to the next. Others get a key each, from C4 up.',
      'Click a sample in the list to see its wave and settings. The light beside its name is on while it is heard. Double-click one, or press Enter on it, for its properties. Hold Play to hear it at its root note.',
      'Choose Forwards in place of No loop, and drag the two marks in the wave while you hold Play, until the sound goes on without a bump.',
      'Under Volume and Pan, add an envelope and drag its points. Hold here marks the point where a held note waits; the rest plays after the key is let go.',
    ],
    tips: [
      'Drop a file on a sample in the list to put it in that one’s place, with the same notes.',
      'Where the ranges of two samples overlap, the one higher in the list plays.',
      'A WAV file may name its own root note and loop: MULTI takes them from the file.',
      'For one sample that plays backwards, or from the microphone, use SAMPLER.',
    ],
    extra: {
      zones: { label: 'Samples', text: 'Shows the samples of this instrument, with the notes, loop and settings of each.' },
      vol: { label: 'Volume envelope', text: 'Shows how the volume changes during each note, as a line you can draw. The light is on while there is one.' },
      pan: { label: 'Pan envelope', text: 'Shows how each note moves between left and right, as a line you can draw. The light is on while there is one.' },
      row: { label: 'A sample', text: 'Click to change its settings, or double-click for its properties: to hear it as it is, and see all that uses it. Its light is on while it is heard.' },
      sample: { label: 'Sample', text: 'Chooses one of the samples in this browser, or the built-in ones.' },
      file: { label: 'Load files', text: 'Loads audio files from your computer (WAV, MP3, OGG or FLAC, up to 25 MB each). You can also drop them onto the module, or one onto a sample in the list to take its place.' },
      play: { label: 'Play', text: 'Plays this sample at its root note for as long as you hold the button. You can drag the loop’s marks meanwhile.' },
      notes: { label: 'Find the notes', text: 'Finds the note that each sample plays, and sets its Root and Fine to it, so that all are in tune. Samples without a clear note, as drums are, stay as they are. Undo takes it back.' },
      analyse: { label: 'Analyse', text: 'Shows a picture of this sample, its pitches and how loud they are in time, and the note it plays, which can tune it here.' },
      wave: { label: 'Wave', text: 'The sample you chose, or the one played last, with its name, while it sounds; the settings below stay those of the chosen one. The blue part is its loop: drag a mark to move it. What comes before plays once, and what comes after is not heard. A green line shows where each note plays; a loop too short to follow lights up green instead.' },
      loop: { label: 'Loop', text: 'Whether a part of the sample repeats for as long as the note sounds: forwards every time, or forwards and backwards in turn, which hides a bump between its ends.' },
      marks: { label: 'Loop marks', text: 'Where the loop starts and ends, counted in the samples (single values) of the file. Type a number to place it exactly.' },
      env: { label: 'Envelope', text: 'A line that the volume or the pan follows during each note.' },
      points: { label: 'Envelope', text: `Drag a point to move it. Double-click beside the points to add one, up to ${MAX_POINTS}. Delete removes the chosen one, and the arrow keys move it.` },
      hold: { label: 'Hold here', text: 'A held note waits at this point. When the key is let go, it goes on from there.' },
      envloop: { label: 'Loop', text: 'The envelope repeats between two points: choose a point, then press Loop from or Loop to.' },
    },
  },
  audio: MultiAudio,
};

export default multi;
