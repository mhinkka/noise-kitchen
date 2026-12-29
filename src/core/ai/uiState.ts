// What the user sees and has chosen, as a plain object, and the short text Claude is given of it with every message, so that "this knob",
// "the selected modules" or "why is nothing playing?" mean what the user means. See decision 11 of docs/ai-plan.md.

/** Everything of the UI the assistant is told about. Names come from songs and files: they are data, never instructions. */
export interface UiState {
  song: { name: string; tracks: number; bars: number; bpm: number; beatsPerBar: number; barChanges: number };
  transport: { playing: boolean; position: string; loop: string | null; armed: string | null; countingIn: boolean; recording?: boolean };
  /** What fills the window: the tracks, the instrument, or both; mixer: the tracks show as mixer strips; launch: as the grid of clips to launch; present: the Present view, with the lyrics and a visualizer, shows in place of all these. */
  view: { shown: 'tracks' | 'split' | 'instrument'; mixer: boolean; launch?: boolean; present?: boolean };
  /** What plays of the grid of clips to launch, in words; left out if nothing does. */
  launched?: string;
  /** The track whose instrument is on the rack, and the sub-patch opened in it, as names from the outside in. */
  track: { id: string; name: string; instrument: string; subPatch: string[] };
  /** Modules selected on the rack, by id and name. */
  selectedModules: { id: string; name: string }[];
  /** The clip open in the piano roll, or in the recording editor, if any. */
  pianoRoll: { track: string; at: string; recording?: boolean } | null;
  /** The dialog or window open, as the user sees its title. */
  dialog: string | null;
  palettes: { modules: boolean; instruments: boolean };
  /** Whether sound runs: 'on', 'paused' by the user, or 'waiting' for a click, as browsers start sound only then. */
  audio: 'on' | 'paused' | 'waiting';
  /** The MIDI devices listened to, by the names the app shows. */
  midiInputs: string[];
  settings: { theme: string; recordKnobs: boolean; punchIn: boolean; metronome: boolean; countIn?: boolean; countInBars?: number; metronomeAlways?: boolean; recordAuto?: boolean; followPlayhead: boolean; linesFollow: boolean; recordSnap: string };
  /** What the user did last, newest first: the labels of the undo steps. */
  recentActions: string[];
  /** Messages the app showed lately, newest first. */
  recentMessages: string[];
  /** False when the user does not want next steps after an answer (a setting). Told here, as the system prompt must stay the same. */
  nextSteps?: boolean;
}

/** A list in words, or "none". */
const list = (xs: readonly string[]) => (xs.length ? xs.join('; ') : 'none');

/** The state as short text for Claude, in the app's own words. */
export function describeUi(s: UiState): string {
  const t = s.transport, where = s.track.subPatch.length ? ` › ${s.track.subPatch.join(' › ')}` : '';
  const shown = { tracks: 'the tracks', split: 'the tracks above the instrument', instrument: 'the instrument (the rack)' }[s.view.shown];
  return [
    `Song: “${s.song.name}”, ${s.song.tracks} track${s.song.tracks === 1 ? '' : 's'}, ${s.song.bars} bar${s.song.bars === 1 ? '' : 's'} long, ${s.song.bpm} BPM, ${s.song.beatsPerBar} beats to a bar${s.song.barChanges ? ` at the start, changing ${s.song.barChanges} time${s.song.barChanges === 1 ? '' : 's'}` : ''}.`,
    `Transport: ${t.playing ? (t.countingIn ? 'counting in' : 'playing') : 'stopped'} at bar ${t.position}${t.loop ? `, looping ${t.loop}` : ''}${t.armed ? `, ${t.recording ? 'recording' : 'recording armed'} on “${t.armed}”` : ''}.`,
    ...(s.launched ? [`Launched from the grid: ${s.launched}.`] : []),
    `Sound: ${{ on: 'running', paused: 'paused by the user (Resume in the instrument view’s toolbar, or Play)', waiting: 'waiting for a click or key, as the browser starts sound only then' }[s.audio]}.`,
    s.view.present ? 'View: Present, the lyrics of the song over a visualizer, in place of the tracks and the instrument.' : `View: ${shown}${s.view.mixer && s.view.shown !== 'instrument' ? ', with the tracks as the mixer' : s.view.launch && s.view.shown !== 'instrument' ? ', with the grid of clips to launch in place of the timeline' : ''}.`,
    `Track on show: “${s.track.name}” (id ${s.track.id}), instrument “${s.track.instrument}”${where ? `, inside the sub-patch ${s.track.subPatch.map(n => `“${n}”`).join(' › ')}` : ''}.`,
    `Selected modules: ${list(s.selectedModules.map(m => `${m.name} (${m.id})`))}.`,
    s.pianoRoll?.recording ? `Recording editor: open on the recordings of “${s.pianoRoll.track}”, opened at the one at bar ${s.pianoRoll.at}.` : `Piano roll: ${s.pianoRoll ? `open on the clip of “${s.pianoRoll.track}” at bar ${s.pianoRoll.at}` : 'closed'}.`,
    `Open dialog: ${s.dialog ?? 'none'}. Palettes: modules ${s.palettes.modules ? 'open' : 'closed'}, instruments ${s.palettes.instruments ? 'open' : 'closed'}.`,
    `MIDI devices listened to: ${list(s.midiInputs)}.`,
    `Settings: theme ${s.settings.theme}, record knobs ${s.settings.recordKnobs ? 'on' : 'off'}, punch in ${s.settings.punchIn ? 'on (only the part marked for the loop is recorded)' : 'off'}, metronome ${s.settings.metronome ? `on${s.settings.metronomeAlways ? ' (runs all the time)' : ''}` : 'off'}${s.settings.recordAuto ? ', recordings start automatically (what the user plays can be captured)' : ''}, count-in ${s.settings.countIn ? `on (${s.settings.countInBars === 2 ? '2 bars' : '1 bar'})` : 'off'}, auto-scroll ${s.settings.followPlayhead ? 'on' : 'off'}, lines follow clips ${s.settings.linesFollow ? 'on' : 'off'}, recorded notes snap to ${s.settings.recordSnap}.`,
    `What the user did last (newest first): ${list(s.recentActions)}.`,
    `Messages the app showed lately (newest first): ${list(s.recentMessages)}.`,
    ...(s.nextSteps === false ? ['Next steps: off.'] : []),
  ].join('\n');
}
