// The assistant's tools that change what the user sees and play the song: set_ui and transport (Command pattern: a name, a JSON schema,
// and a plan of what to do). An input is checked against the app as it is, and turned into a list of steps only if every part of it is
// right, so that a call does all it asks or nothing. ui/ai/appControl.ts carries the steps out. Recording is not offered: it waits for
// the approvals of phase 5. See "The tools" in docs/ai-plan.md.
import { barAt, beatOfBar } from '../bars';
import type { BetaTool } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { offBy } from '../groups';
import { trackName, type Song } from '../song';
import { SubPath } from '../subPath';
import type { ModType, Patch } from '../types';
import { moduleLabel } from './songReader';
import { sceneName, slotPlace } from '../launchGrid';
import { sceneIn } from './sceneOps';
import { ToolInputError, trackIn } from './toolInput';

/** The views. */
export const VIEW_NAMES = ['tracks', 'split', 'instrument'] as const;
/** A view: the tracks, both, or the instrument (the rack). */
export type ViewName = typeof VIEW_NAMES[number];

/** The dialogs Claude may open, with what each is for, in the words the tool's description gives Claude. */
export const DIALOGS = {
  settings: 'Settings',
  song: 'Song properties: the song’s name, description, saving and opening songs',
  instrument: 'Instrument properties: the instrument’s name, description, category, saving and opening instruments',
  samples: 'Samples: every sample and recording in this browser, to hear, rename, sort into categories and delete',
  libraries: 'Module libraries: sub-patches to add as modules',
  welcome: 'Welcome: example songs and instruments to start from, and connecting a MIDI keyboard',
  help: 'The documentation of a module type (give helpModule)',
  shareSong: 'Share the song as a link',
  exportSong: 'Export the song as audio, or as stems',
  modifySong: 'Modify with the assistant: has you work on the whole song in passes; the user starts it there once this answer has ended',
  saveMidi: 'Save the song as a MIDI file',
  share: 'Share the instrument as a link',
  export: 'Export the instrument’s sound as audio',
} as const;
/** A dialog Claude may open. */
export type DialogName = keyof typeof DIALOGS;

/** What a setting may be: on or off, a number in a range, or one of some values. */
export type SettingRule =
  | { kind: 'bool'; about: string }
  | { kind: 'range'; min: number; max: number; about: string }
  | { kind: 'choice'; values: readonly (string | number)[]; about: string };

/** One step of set_ui, in the order they are carried out. */
export type UiStep =
  | { do: 'view'; view: ViewName }
  | { do: 'mixer'; on: boolean }
  /** The grid of clips to launch in place of the timeline. */
  | { do: 'launch'; on: boolean }
  /** The Present view in place of the tracks and the instrument. */
  | { do: 'present'; on: boolean }
  | { do: 'track'; id: string }
  | { do: 'subPatch'; path: SubPath }
  | { do: 'select'; ids: string[] }
  | { do: 'show'; id: string }
  | { do: 'roll'; clip: string | null; recording?: boolean }
  | { do: 'palettes'; modules?: boolean; instruments?: boolean }
  | { do: 'rackZoom'; zoom: number }
  | { do: 'settings'; change: Record<string, string | number | boolean> }
  | { do: 'dialog'; dialog: DialogName | null; module?: ModType };

/** One step of transport. Places are in beats from the start of the song. */
export type TransportStep =
  | { do: 'play'; from?: number }
  | { do: 'stop' }
  /** Launches a scene or, with a track, its clip there; without a scene, stops what is launched, or gives the tracks back to the timeline. */
  | { do: 'launch'; scene: string; track?: string }
  | { do: 'stopClips' }
  | { do: 'backToTimeline' }
  | { do: 'seek'; beat: number }
  | { do: 'loop'; start: number; end: number }
  | { do: 'loopOn'; on: boolean }
  /** Records the track, from a place or from where the playhead is. */
  | { do: 'record'; track: string; from?: number };

/** What set_ui and transport read of the app to check an input. */
export interface UiWorld {
  song: Song;
  /** The track whose instrument is on the rack. */
  shownTrack: string;
  /** The sub-patch opened on the rack, as module ids from the rack. */
  path: SubPath;
  /** A module type by its type or name, or undefined. */
  moduleType(key: string): ModType | undefined;
}

/** The longest a song may be for Claude's places, in bars: far beyond any song, but a limit to a wrong number. */
const MAX_BAR = 10_000;

/** Builds the two tools' definitions; settings: what set_ui may change in Settings. Called once, so that the tools stay cached. */
export function uiTools(settings: Readonly<Record<string, SettingRule>>): BetaTool[] {
  const settingText = Object.entries(settings).map(([k, r]) =>
    `${k} (${r.kind === 'bool' ? 'true or false' : r.kind === 'range' ? `${r.min} to ${r.max}` : r.values.map(v => JSON.stringify(v)).join(', ')}): ${r.about}`).join('; ');
  const ids = (description: string) => ({ type: 'array', items: { type: 'string' }, description });
  return [
    {
      name: 'set_ui', eager_input_streaming: true,
      description: 'Changes what the user sees, to show them how to do something or where something is. Give only what should change; the parts are done in the order listed here, and all of them or, if any part is wrong, none. Returns the state of the UI afterwards. It changes nothing in the song or the instruments.',
      input_schema: {
        type: 'object', additionalProperties: false,
        properties: {
          view: { type: 'string', enum: [...VIEW_NAMES], description: 'tracks: only the timeline; split: the tracks above the rack; instrument: only the rack.' },
          mixer: { type: 'boolean', description: 'Show the tracks as mixer strips instead of the timeline (in the tracks or split view).' },
          launch: { type: 'boolean', description: 'Show the grid of clips to launch, with its scenes, instead of the timeline (in the tracks or split view).' },
          present: { type: 'boolean', description: 'Show the Present view in place of the tracks and the rack: the lyrics of the song, following it, over a visualizer. There the user also writes the lyrics and sets when each line is sung.' },
          track: { type: 'string', description: 'A track (id or name) whose instrument the rack shows.' },
          subPatch: ids('Opens a sub-patch on the rack: the ids of the sub-patch modules from the rack inwards. An empty list goes back to the rack.'),
          selectModules: ids('Selects these modules (ids) in the patch on the rack; an empty list clears the selection.'),
          showModule: { type: 'string', description: 'A module id in the patch on the rack: selects it and scrolls it into sight, showing the rack if hidden.' },
          pianoRoll: { type: 'string', description: 'A clip id to open under the tracks, or "close": notes open in the piano roll, and a recording in the recording editor, which shows all recordings of its track large, to split, move, trim, fade and mix.' },
          modulePalette: { type: 'boolean', description: 'Open or close the palette of modules at the left of the rack.' },
          instrumentPalette: { type: 'boolean', description: 'Open or close the palette of instruments at the left of the tracks.' },
          rackZoom: { type: 'number', description: 'The rack’s zoom, 0.25 to 2 (1 is 100%).' },
          settings: { type: 'object', description: `Settings to change, by name: ${settingText}.` },
          dialog: { type: 'string', enum: [...Object.keys(DIALOGS), 'close'], description: `A dialog to open, or close to close any dialog open. ${Object.entries(DIALOGS).map(([k, v]) => `${k}: ${v}`).join('; ')}.` },
          helpModule: { type: 'string', description: 'With dialog help: the module type or name.' },
        },
      },
    },
    {
      name: 'transport',
      eager_input_streaming: true,
      description: 'Plays or stops the song, moves the playhead, sets the loop, or records. Places are bars counted from 1, with decimals for a part of a bar (2.5 is halfway through bar 2). Setting the loop is a change to the song that Undo takes back. record shows the track and records what the user plays on it (their MIDI keyboard, the on-screen keys, or, for a track that records the microphone, their voice or instrument), from bar if given, until stop; the notes recorded are an undo step of their own. Recording from the microphone first asks the user\'s yes in the panel. To record only some bars anew (punch-in), mark them with loop, then loopOff unless they should come round again, switch the setting punchIn on, and record: the song starts two bars before them, what is played replaces the notes there, and recording ends by itself after them. While punchIn is on, every recording keeps to the part marked. Record only when the user asks to.',
      input_schema: {
        type: 'object', additionalProperties: false, required: ['action'],
        properties: {
          action: { type: 'string', enum: ['play', 'stop', 'moveTo', 'loop', 'loopOff', 'record', 'launch', 'stopClips', 'backToTimeline'], description: 'play (from bar, if given), stop (which also ends a recording), moveTo bar, loop from bar to toBar (switching the loop on), loopOff, or record (the track given or the one on show, from bar if given). launch starts a scene of the grid of clips at the next bar, or with a track only its clip there; what is launched repeats until another is, stopClips stops all of it, and backToTimeline has the tracks play the timeline again.' },
          scene: { type: 'string', description: 'For launch: the scene, by name.' },
          track: { type: 'string', description: 'For record: the track (id or name); the one on the rack if left out. For launch: the track whose clip to start; without it the whole scene.' },
          bar: { type: 'number', description: 'Where: for play and moveTo, and where a loop starts.' },
          toBar: { type: 'number', description: 'Where a loop ends: the loop plays up to it, not including it (bar 1 to 5 is four bars).' },
        },
      },
    },
  ];
}

/** The input as an object, or an error. */
function objectOf(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ToolInputError('The input must be an object.');
  return input as Record<string, unknown>;
}

/** Checks that each property is known and of its type: string, boolean, number, string[] or object. */
function checkTypes(name: string, i: Record<string, unknown>, types: Record<string, string>) {
  for (const [k, v] of Object.entries(i)) {
    const t = types[k];
    if (!t) throw new ToolInputError(`${name} takes no “${k}”. It takes: ${Object.keys(types).join(', ')}.`);
    if (v === null || v === undefined) continue;
    const ok = t === 'string[]' ? Array.isArray(v) && v.every(x => typeof x === 'string')
      : t === 'object' ? typeof v === 'object' && !Array.isArray(v)
        : t === 'number' ? typeof v === 'number' && Number.isFinite(v) : typeof v === t;
    if (!ok) throw new ToolInputError(`“${k}” must be ${t === 'string[]' ? 'a list of strings' : `a ${t}`}.`);
  }
}

/** The modules of a patch, for an error that names a module not in it. */
const moduleList = (p: Patch) => p.modules.map(m => `${moduleLabel(m)} (${m.id})`).join(', ') || 'none';

/** Checks one setting's value against its rule. */
function checkSetting(name: string, v: unknown, rule: SettingRule | undefined): string | number | boolean {
  if (!rule) throw new ToolInputError(`There is no setting “${name}” that can be changed here.`);
  if (rule.kind === 'bool' && typeof v === 'boolean') return v;
  if (rule.kind === 'range' && typeof v === 'number' && v >= rule.min && v <= rule.max) return v;
  if (rule.kind === 'choice' && (typeof v === 'string' || typeof v === 'number') && rule.values.includes(v)) return v;
  throw new ToolInputError(`The setting “${name}” cannot be ${JSON.stringify(v)}.`);
}

/** The steps of a set_ui input, checked against the app; throws a ToolInputError for any part that is wrong. */
export function planUi(input: unknown, w: UiWorld, settings: Readonly<Record<string, SettingRule>>): UiStep[] {
  const i = objectOf(input);
  checkTypes('set_ui', i, {
    view: 'string', mixer: 'boolean', launch: 'boolean', present: 'boolean', track: 'string', subPatch: 'string[]', selectModules: 'string[]', showModule: 'string', pianoRoll: 'string',
    modulePalette: 'boolean', instrumentPalette: 'boolean', rackZoom: 'number', settings: 'object', dialog: 'string', helpModule: 'string',
  });
  const steps: UiStep[] = [];
  const given = (k: string) => i[k] !== undefined && i[k] !== null;
  if (given('view')) {
    if (!VIEW_NAMES.includes(i.view as ViewName)) throw new ToolInputError(`“view” must be one of ${VIEW_NAMES.join(', ')}.`);
    steps.push({ do: 'view', view: i.view as ViewName });
  }
  if (given('mixer')) steps.push({ do: 'mixer', on: i.mixer as boolean });
  if (given('launch')) steps.push({ do: 'launch', on: i.launch as boolean });
  if (given('present')) steps.push({ do: 'present', on: i.present as boolean });

  // Which track and which level of its instrument the rack will show, to check the modules named against
  let track = w.song.tracks.find(t => t.id === w.shownTrack) ?? w.song.tracks[0], path = w.path.validIn(track.instrument);
  if (given('track')) {
    track = trackIn(w.song, i.track as string);
    if (track.id !== w.shownTrack) { path = SubPath.ROOT; steps.push({ do: 'track', id: track.id }); }
  }
  if (given('subPatch')) {
    let at = SubPath.ROOT;
    for (const id of i.subPatch as string[]) {
      const level = at.in(track.instrument)!, m = level.modules.find(x => x.id === id);
      if (!m?.sub) throw new ToolInputError(`“${id}” is not a sub-patch in ${at.isRoot ? 'the rack' : `“${at.names(track.instrument).join(' › ')}”`}. Its modules: ${moduleList(level)}.`);
      at = at.child(id);
    }
    path = at;
    steps.push({ do: 'subPatch', path });
  }
  const shown = path.in(track.instrument) ?? track.instrument;
  const inShown = (id: string) => {
    if (!shown.modules.some(m => m.id === id)) throw new ToolInputError(`There is no module “${id}” in the patch on the rack. Its modules: ${moduleList(shown)}.`);
    return id;
  };
  if (given('selectModules')) steps.push({ do: 'select', ids: (i.selectModules as string[]).map(inShown) });
  if (given('showModule')) steps.push({ do: 'show', id: inShown(i.showModule as string) });

  if (given('pianoRoll')) {
    const key = i.pianoRoll as string;
    if (key === 'close') steps.push({ do: 'roll', clip: null });
    else {
      const c = w.song.tracks.flatMap(t => t.clips).find(x => x.id === key) ?? slotPlace(w.song, key)?.clip;
      if (!c) throw new ToolInputError(`There is no clip “${key}”. read_song lists the clips.`);
      steps.push({ do: 'roll', clip: key, ...(c.kind === 'audio' ? { recording: true } : {}) });
    }
  }
  if (given('modulePalette') || given('instrumentPalette')) {
    steps.push({ do: 'palettes', ...(given('modulePalette') ? { modules: i.modulePalette as boolean } : {}), ...(given('instrumentPalette') ? { instruments: i.instrumentPalette as boolean } : {}) });
  }
  if (given('rackZoom')) {
    const z = i.rackZoom as number;
    if (z < 0.25 || z > 2) throw new ToolInputError('“rackZoom” must be from 0.25 to 2.');
    steps.push({ do: 'rackZoom', zoom: z });
  }
  if (given('settings')) {
    const change = Object.fromEntries(Object.entries(i.settings as Record<string, unknown>).map(([k, v]) => [k, checkSetting(k, v, settings[k])]));
    if (Object.keys(change).length) steps.push({ do: 'settings', change });
  }
  if (given('dialog')) {
    const d = i.dialog as string;
    if (d === 'close') steps.push({ do: 'dialog', dialog: null });
    else if (!(d in DIALOGS)) throw new ToolInputError(`There is no dialog “${d}”. The dialogs: ${Object.keys(DIALOGS).join(', ')}.`);
    else if (d === 'help') {
      const type = given('helpModule') ? w.moduleType(i.helpModule as string) : undefined;
      if (!type) throw new ToolInputError('dialog help needs helpModule: a module type or name, such as VCF.');
      steps.push({ do: 'dialog', dialog: 'help', module: type });
    } else steps.push({ do: 'dialog', dialog: d as DialogName });
  } else if (given('helpModule')) throw new ToolInputError('helpModule goes with dialog help.');
  if (!steps.length) throw new ToolInputError('Nothing to change: give at least one part.');
  return steps;
}

/** A bar number, 1-based with decimals, as beats from the start. */
function beatOf(name: string, bar: unknown, s: Song): number {
  if (typeof bar !== 'number' || !Number.isFinite(bar) || bar < 1 || bar > MAX_BAR) throw new ToolInputError(`“${name}” must be a bar from 1 to ${MAX_BAR}.`);
  return beatOfBar(s, bar);
}

/** The step of a transport input, checked; throws a ToolInputError when it is wrong. */
export function planTransport(input: unknown, s: Song, shownTrack = s.tracks[0]?.id): TransportStep {
  const i = objectOf(input);
  checkTypes('transport', i, { action: 'string', bar: 'number', toBar: 'number', track: 'string', scene: 'string' });
  const has = (k: string) => i[k] !== undefined && i[k] !== null;
  switch (i.action) {
    case 'play': return has('bar') ? { do: 'play', from: beatOf('bar', i.bar, s) } : { do: 'play' };
    case 'stop': return { do: 'stop' };
    case 'stopClips': return { do: 'stopClips' };
    case 'backToTimeline': return { do: 'backToTimeline' };
    case 'launch': {
      if (!has('scene')) throw new ToolInputError('launch needs a scene.');
      const scene = sceneIn(s, i.scene as string), t = has('track') ? trackIn(s, i.track as string) : undefined;
      if (t && !t.slots?.[scene.id]) throw new ToolInputError(`“${trackName(t)}” has no clip in the scene “${sceneName(s, scene.id)}”.`);
      return { do: 'launch', scene: scene.id, ...(t ? { track: t.id } : {}) };
    }
    case 'moveTo':
      if (!has('bar')) throw new ToolInputError('moveTo needs a bar.');
      return { do: 'seek', beat: beatOf('bar', i.bar, s) };
    case 'loop': {
      if (!has('bar') && !has('toBar')) return { do: 'loopOn', on: true };
      if (!has('bar') || !has('toBar')) throw new ToolInputError('loop needs both bar and toBar, or neither to switch the loop on as it was.');
      const start = beatOf('bar', i.bar, s), end = beatOf('toBar', i.toBar, s);
      if (end <= start) throw new ToolInputError('toBar must be after bar.');
      return { do: 'loop', start, end };
    }
    case 'loopOff': return { do: 'loopOn', on: false };
    case 'record': {
      const t = has('track') ? trackIn(s, i.track as string) : s.tracks.find(x => x.id === shownTrack) ?? s.tracks[0];
      const off = offBy(s, t);
      if (off) throw new ToolInputError(`“${trackName(off)}”${off === t ? '' : `, the group of “${trackName(t)}”,`} is switched off; switch it on (edit_song mix off: false) to record on it.`);
      return has('bar') ? { do: 'record', track: t.id, from: beatOf('bar', i.bar, s) } : { do: 'record', track: t.id };
    }
    default: throw new ToolInputError('“action” must be one of play, stop, moveTo, loop, loopOff, record, launch, stopClips, backToTimeline.');
  }
}

/** How a place in beats is said: bar and beat, as the app shows it. */
const placeText = (beat: number, s: Song) => {
  const { index, start } = barAt(s, beat);
  return `${index + 1}.${Math.round((Math.max(0, beat - start) + 1) * 100) / 100}`;
};

/** The words of a chip in the panel for what set_ui did. */
export function uiStepsText(steps: readonly UiStep[]): string {
  const said = steps.map(st => {
    switch (st.do) {
      case 'view': return st.view === 'tracks' ? 'Showed the tracks' : st.view === 'split' ? 'Showed the tracks and the rack' : 'Showed the rack';
      case 'mixer': return st.on ? 'Showed the mixer' : 'Showed the timeline';
      case 'launch': return st.on ? 'Showed the grid of clips' : 'Showed the timeline';
      case 'present': return st.on ? 'Opened the Present view' : 'Closed the Present view';
      case 'track': return 'Showed another track';
      case 'subPatch': return st.path.isRoot ? 'Went back to the rack' : 'Opened a sub-patch';
      case 'select': return st.ids.length ? 'Selected modules' : 'Cleared the selection';
      case 'show': return 'Showed a module';
      case 'roll': return st.clip ? `Opened the ${st.recording ? 'recording editor' : 'piano roll'}` : 'Closed the editor under the tracks';
      case 'palettes': return 'Changed the palettes';
      case 'rackZoom': return `Zoomed the rack to ${Math.round(st.zoom * 100)}%`;
      case 'settings': return 'Changed settings';
      case 'dialog': return st.dialog ? `Opened ${st.dialog === 'help' ? 'the documentation' : DIALOGS[st.dialog].split(':')[0]}` : 'Closed the dialog';
    }
  });
  return said.join(', ');
}

/** The words of a chip for what transport did. */
export function transportText(st: TransportStep, s: Song): string {
  switch (st.do) {
    case 'play': return st.from === undefined ? 'Played the song' : `Played from ${placeText(st.from, s)}`;
    case 'stop': return 'Stopped the song';
    case 'stopClips': return 'Stopped the clips launched';
    case 'backToTimeline': return 'Went back to the timeline';
    case 'launch': return st.track ? `Launched the clip of “${trackName(s.tracks.find(t => t.id === st.track)!)}” in “${sceneName(s, st.scene)}”` : `Launched the scene “${sceneName(s, st.scene)}”`;
    case 'seek': return `Moved to ${placeText(st.beat, s)}`;
    case 'loop': return `Looped ${placeText(st.start, s)} to ${placeText(st.end, s)}`;
    case 'loopOn': return st.on ? 'Turned the loop on' : 'Turned the loop off';
    case 'record': {
      const t = s.tracks.find(x => x.id === st.track);
      return `Recorded on “${t ? trackName(t) : '?'}”${st.from === undefined ? '' : ` from ${placeText(st.from, s)}`}`;
    }
  }
}
