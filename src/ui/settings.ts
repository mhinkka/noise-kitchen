// App settings: how the page looks and behaves in this browser, not part of any instrument.
// A small store outside React, so animation loops and the tooltip can read it without re-rendering.
import { VISUALIZERS, type VisualizerId } from '../core/visualizers';
import { tidyDrumLayout } from '../core/drumLayout';
import { tidyTemplateRef, type TemplateRef } from '../core/rackTemplates';
import type { DrumLayout } from '../core/types';
import { levelOf, type ImproveLevel } from '../core/ai/keepRule';
import { clamp } from '../core/params';
import { DEFAULT_EFFORT, DEFAULT_MODEL, effortOf, modelIdOf, type Effort } from '../core/ai/models';
import { useSyncExternalStore } from 'react';
import { tidyPalette } from '../core/cableOps';
import { CABLE_COLORS, SECTION_COLORS } from '../core/cableColors';
import { tidyFamilyColors } from '../core/moduleGroups';
import { STAMPS, type Stamp } from '../core/chordStamp';
import { DEFAULT_HUMAN, tidyHumanizing, type Humanizing } from '../core/humanize';
import { ROLL_LANES, type RollLane } from '../core/lanes';
import { REC_LANES, type RecLane } from '../core/recordingPieces';
import { LAUNCH_WHEN, type LaunchWhen } from '../core/launch';
import { themeOf, type ThemeId } from '../core/themes';
import { DEFAULT_ROLL_ZOOM, DEFAULT_ZOOM, SNAPS, ZOOMS, type Snap } from '../core/timeline';

/** What fills the window: the tracks, the shown track's instrument, or both with a divider between. */
export type View = 'tracks' | 'split' | 'instrument';

/** Whether a row shows over the tracks, as that of the chords: 'auto' while the song has something in it. */
export type RowShown = 'auto' | 'on' | 'off';

/** How often scopes, meters, lights and jack readings are redrawn, in frames per second; 0 = never, 'full' = every frame. */
export type UiRate = 'full' | 30 | 15 | 5 | 0;

export interface Settings {
  /** The look of the app: one of THEMES (core/themes.ts). */
  theme: ThemeId;
  /** Whether the pictures of a theme that has any are shown. */
  decorations: boolean;
  /** Whether everything gets the colours of a theme as it is chosen (see ui/themeEverywhere.ts). */
  themeEverywhere: boolean;
  /** How often the live displays redraw. Slower rates leave more of the computer for sound. */
  uiRate: UiRate;
  /** Whether the CPU meter shows in the toolbar (and measures the rack). */
  showCpu: boolean;
  /** Hover time before a tooltip shows, in ms; 0 = no hover tooltips (keyboard focus still shows them). */
  tipDelay: number;
  /** How large the controls without a zoom of their own are: 1 is normal (ui/controlSize.ts). */
  controlSize: number;
  /** How far cables droop: 1 is normal. */
  cableSag: number;
  /** How opaque cables are, from CABLE_OPACITY.min to 1; one under the pointer is always fully opaque. */
  cableOpacity: number;
  /** Whether cables are drawn; when false only their plugs show (the toolbar's Cables switch). */
  showCables: boolean;
  /** The colours new cables take in turn, and that a click on a cable steps through (#rrggbb). */
  cablePalette: string[];
  /** The colours new tracks take in turn, and that a track's menu offers (#rrggbb). */
  trackPalette: string[];
  /** The colours the sections of a song take by their names, and that their menu offers. */
  sectionPalette: string[];
  /** The colours given to families of modules, by the family's id (#rrggbb); the others have their own. */
  moduleColors: Record<string, string>;
  /** Whether all modules have one colour instead, and which (#rrggbb). */
  oneModuleColor: boolean;
  moduleColor: string;
  /** Whether the audio output is restarted by itself when the sound starts lagging behind (see audio/outputDelay.ts). */
  steadyAudio: boolean;
  /** Whether all sound is paused (the Pause button in the main toolbar); kept so a reload stays paused. */
  paused: boolean;
  /** What fills the window (the toolbar's view buttons). */
  view: View;
  /** The last view that filled the window alone, which a double-click on the divider goes back to. */
  singleView: Exclude<View, 'split'>;
  /** Whether the Add module and Add track palettes are open. */
  showModules: boolean;
  showInstruments: boolean;
  /** The tracks' share of the height while both views show. */
  splitAt: number;
  /** The timeline's zoom, in pixels per beat: one of ZOOMS. */
  timelineZoom: number;
  /** What clips snap to, on the timeline and in the recording editor. */
  timelineSnap: Snap;
  /** Whether the row of chords shows. */
  chordRow: RowShown;
  /** Whether the row of sections shows. */
  sectionRow: RowShown;
  /** Whether the row of the lyrics shows over the tracks. */
  lyricRow: RowShown;
  /** The piano roll's zoom, likewise, and what its notes snap to. */
  rollZoom: number;
  rollSnap: Snap;
  /** Whether the piano roll keeps new and moved notes in the key of the song. */
  rollScale: boolean;
  /** What the strip under the notes of the piano roll shows, if anything. */
  rollLane: RollLane;
  /** What the strip under the recording editor shows, to paint it along recordings, if anything. */
  recLane: RecLane;
  /** The knob whose line is worked on in their place, as ui/roll/knobStrip.tsx names it, or ''. */
  laneKnob: string;
  /** Whether dragging over a recording in its editor selects a part of it, in place of moving the piece. */
  recPart: boolean;
  /** Whether the piano roll shows the notes of a drum kit as a grid of drums. */
  rollDrums: boolean;
  /** What a click in the piano roll writes: one note, or a chord. */
  rollStamp: Stamp;
  /** How much Humanize varies notes, as chosen last (core/humanize.ts). */
  human: Humanizing;
  /** Auto-scroll: whether the timeline, the piano roll and the recording editor keep the play position in view. Without it they show the place under the mouse (ui/tracks/timelineCursor.tsx). */
  followPlayhead: boolean;
  /** Whether the lines under a clip go along when it is moved or copied (core/lineMoves.ts). */
  linesFollow: boolean;
  /** Whether the tracks pane shows the mixer, a strip for each track, in place of the timeline. */
  mixer: boolean;
  /** Whether the tracks pane shows the grid of clips to launch in place of the timeline, and when what is launched there starts. */
  launch: boolean;
  /** Whether the Present view shows, in place of the tracks and the instrument. */
  present: boolean;
  /** Whether the lyrics show there, and which visualizer. */
  presentLyrics: boolean; visualizer: VisualizerId | 'off';
  /** The size of the lyrics while they play along, as a share of the usual one. */
  lyricSize: number;
  launchWhen: LaunchWhen;
  /** Whether the pads of a known controller launch scenes and clips while the grid shows, in place of playing drums. */
  padsLaunch: boolean;
  /** The grid the starts of recorded notes are moved to; 'off' keeps them as played. */
  recordSnap: Snap;
  /** Whether a recording is clicked along with. */
  metronome: boolean;
  /** Whether a recording is counted in, and for how many bars. */
  countIn: boolean;
  countInBars: 1 | 2;
  /** Whether the metronome, when on, clicks all the time. */
  metronomeAlways: boolean;
  /** Whether a recording starts by itself on an armed track, and what is played on others is kept for capturing it (core/capture.ts). Never together with punchIn. */
  recordAuto: boolean;
  /** Whether a recording also writes the knobs that are turned into their lines. */
  recordKnobs: boolean;
  /** Whether notes recorded over others become a new take, with those there kept under it, in place of being added to them (core/noteRounds.ts). */
  recordTakes: boolean;
  /** Whether only the stretch marked for the loop is recorded (punch-in recording, see core/punch.ts). */
  punchIn: boolean;
  /** Whether files of songs leave out what no clip plays of their recordings (ui/fileSamples.ts). */
  smallFiles: boolean;
  /** How much earlier microphone takes are put than measured, in milliseconds, for a delay the browser does not report. */
  takeShift: number;
  /** The Claude model the assistant uses, by id (core/ai/models.ts). Not secret: the key itself is never a setting. */
  aiModel: string;
  /** How hard the assistant thinks. */
  aiEffort: Effort;
  /** Whether the assistant's panel is open rather than folded (either shows only once the assistant is enabled). */
  assistantOpen: boolean;
  /** The width of the assistant's panel, in pixels. */
  assistantWidth: number;
  /** The height of the field to ask the assistant in, in pixels. */
  assistantField: number;
  /** Whether the assistant may search the web (decision 53). Off at first: searches cost extra, and an organization may not allow them. */
  aiWebSearch: boolean;
  /** Whether next steps are suggested after each of the assistant's answers (decision 72). */
  aiNextSteps: boolean;
  /** Whether the assistant improves a song as it is opened from a MIDI file, and how far it may go (decision 69). Off at first, as it costs. */
  improveMidi: boolean;
  improveLevel: ImproveLevel;
  /** The tracks whose rows of lines are shown in the tracks view, by id (see ui/useLines.ts). */
  lineTracks: string[];
  /** The rows of lines folded to a thin strip, by track and knob (see ui/useLines.ts). */
  lineFolds: string[];
  /** The track groups whose tracks are folded away (see ui/tracks/groupView.tsx). */
  groupFolds: string[];
  /** Which MIDI ports are listened to, by name; one that is not here is up to its device (see core/midiDevices). */
  midiIn: Record<string, boolean>;
  /** Which MIDI ports the song's tempo is sent to, likewise. */
  midiOut: Record<string, boolean>;
  /** What the faders of a known controller move: the volumes of four tracks, or the volume and pan of the track shown, and the master volume. */
  faders: 'tracks' | 'shown';
  /** Whether a bar over the rack says what the knobs of a known controller move. */
  controllerBar: boolean;
  /** Whether a panel beside the rack says what each control of the MIDI device does, while one is connected. */
  controllerGuide: boolean;
  /** Whether a known controller shows what happens, on its display and pads. It takes a permission of its own from the browser. */
  midiShow: boolean;
  /** Whether the pads of a MIDI controller play the track with the drum kit. */
  padDrums: boolean;
  /** The rows and pads that a new drum kit starts with; without it, the usual ones (core/drumLayout.ts). */
  newDrums?: DrumLayout;
  /** The template that new instruments begin with; without it, the empty one (ui/templates/templateStore.ts). */
  rackTemplate?: TemplateRef;
  /** The toolbar items that always show, as "tracks.snap", and the toolbars that show everything on several lines, by id (ui/toolbar.tsx). */
  toolbarPins: string[];
  toolbarLines: string[];
  /** Whether a control moves a knob mapped to it only once it has met it. */
  midiPickup: boolean;
}

export const UI_RATES: { id: UiRate; label: string }[] = [
  { id: 'full', label: 'Full speed (every screen frame)' },
  { id: 30, label: '30 times a second' },
  { id: 15, label: '15 times a second' },
  { id: 5, label: '5 times a second' },
  { id: 0, label: 'Off: displays stand still' },
];
export const TIP_DELAYS = [{ id: 250, label: 'Quickly' }, { id: 550, label: 'Normally' }, { id: 1000, label: 'Slowly' }, { id: 0, label: 'Never on hover' }];
/** The sizes of the controls to choose from. */
export const CONTROL_SIZES = [0.6, 0.7, 0.8, 0.9, 1, 1.15, 1.3].map(id => ({ id, label: `${Math.round(id * 100)}%${id === 1 ? ' (normal)' : ''}` }));
export const CABLE_SAGS = [{ id: 0.4, label: 'Tight' }, { id: 1, label: 'Normal' }, { id: 1.7, label: 'Loose' }];
/** The cable opacity slider's range and step. */
export const CABLE_OPACITY = { min: 0.2, max: 1, step: 0.05 };

/** The views, as the toolbar offers them. */
export const VIEWS: { id: View; label: string; tip: string }[] = [
  { id: 'tracks', label: 'Tracks', tip: 'Show only the tracks' },
  { id: 'split', label: 'Split', tip: 'Show the tracks above the instrument' },
  { id: 'instrument', label: 'Instrument', tip: 'Show only the instrument' },
];
/** How little and how much of the height the tracks can take in the split view. */
export const SPLIT = { min: 0.1, max: 0.9 };
/** How narrow and how wide the assistant's panel can be made, in pixels; a small window limits it further. */
export const ASSISTANT_WIDTH = { min: 280, max: 900 };
/** How low and how high the field to ask in can be made, in pixels: at least as the two buttons beside it; half of the window limits it further. */
export const ASSISTANT_FIELD = { min: 70, max: 2000 };

/** A number read back, kept within a range; the fallback if it is no number. */
const within = (x: unknown, { min, max }: { min: number; max: number }, fallback: number) => {
  const n = Number(x);
  return Number.isFinite(n) ? clamp(n, min, max) : fallback;
};

/** The sizes of the lyrics there are. */
export const LYRIC_SIZE = { min: 0.5, max: 2.5 };

/** Whether the window is wide enough for the palettes to be open from the start. */
const roomy = () => globalThis.innerWidth >= 900;

const KEY = 'modsynth.settings.v1';

function load(): Settings {
  const d: Settings = { theme: 'mixed', decorations: true, themeEverywhere: false, uiRate: 'full', showCpu: true, tipDelay: 550, controlSize: 1, cableSag: 1, cableOpacity: 0.85, showCables: true, cablePalette: [...CABLE_COLORS], trackPalette: [...CABLE_COLORS], sectionPalette: [...SECTION_COLORS], moduleColors: {}, oneModuleColor: false, moduleColor: CABLE_COLORS[3], steadyAudio: true, paused: false, view: 'instrument', singleView: 'instrument', showModules: roomy(), showInstruments: roomy(), splitAt: 0.4, timelineZoom: DEFAULT_ZOOM, timelineSnap: 'beat', chordRow: 'auto', sectionRow: 'auto', lyricRow: 'auto', rollZoom: DEFAULT_ROLL_ZOOM, rollSnap: 'quarter', rollLane: 'off', laneKnob: '', rollDrums: true, rollStamp: 'off', human: DEFAULT_HUMAN, rollScale: true, recLane: 'off', recPart: false, followPlayhead: true, linesFollow: true, mixer: false, launch: false, present: false, presentLyrics: true, visualizer: 'aurora', lyricSize: 1, launchWhen: 'bar', padsLaunch: true, recordSnap: 'off', metronome: true, countIn: true, countInBars: 1, metronomeAlways: false, recordAuto: false, recordKnobs: false, recordTakes: false, punchIn: false, smallFiles: true, takeShift: 0, aiModel: DEFAULT_MODEL, aiEffort: DEFAULT_EFFORT, assistantOpen: false, assistantWidth: 380, assistantField: ASSISTANT_FIELD.min, aiWebSearch: false, aiNextSteps: true, improveMidi: false, improveLevel: 'sounds', lineTracks: [], lineFolds: [], groupFolds: [], midiIn: {}, midiOut: {}, faders: 'tracks', controllerBar: true, controllerGuide: false, midiShow: false, padDrums: true, midiPickup: true, toolbarPins: [], toolbarLines: [] };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!raw) return d;
    // Starting automatically went with the metronome always on before it had a switch. Before the count-in had one, it went with the metronome; and what is Present now showed only lyrics
    const s = { ...d, countIn: raw.metronome !== false, recordAuto: raw.metronome !== false && raw.metronomeAlways, present: raw.lyrics, ...raw } as Settings;
    s.theme = themeOf(s.theme).id;
    if (!UI_RATES.some(r => r.id === s.uiRate)) s.uiRate = d.uiRate;
    if (!TIP_DELAYS.some(r => r.id === s.tipDelay)) s.tipDelay = d.tipDelay;
    if (!CONTROL_SIZES.some(r => r.id === s.controlSize)) s.controlSize = d.controlSize;
    if (!CABLE_SAGS.some(r => r.id === s.cableSag)) s.cableSag = d.cableSag;
    s.cableOpacity = within(s.cableOpacity, CABLE_OPACITY, d.cableOpacity);
    if (!VIEWS.some(v => v.id === s.view)) s.view = d.view;
    if (s.singleView !== 'tracks') s.singleView = 'instrument';
    s.splitAt = within(s.splitAt, SPLIT, d.splitAt);
    s.assistantWidth = within(s.assistantWidth, ASSISTANT_WIDTH, d.assistantWidth);
    s.assistantField = within(s.assistantField, ASSISTANT_FIELD, d.assistantField);
    if (!ZOOMS.some(z => z === s.timelineZoom)) s.timelineZoom = d.timelineZoom;
    if (!ZOOMS.some(z => z === s.rollZoom)) s.rollZoom = d.rollZoom;
    for (const k of ['timelineSnap', 'rollSnap', 'recordSnap'] as const) if (!SNAPS.some(x => x.id === s[k])) s[k] = d[k];
    if (!ROLL_LANES.includes(s.rollLane)) s.rollLane = 'off';
    if (!REC_LANES.includes(s.recLane)) s.recLane = 'off';
    if (typeof s.laneKnob !== 'string') s.laneKnob = '';
    s.recPart = s.recPart === true;
    if (!STAMPS.some(x => x.id === s.rollStamp)) s.rollStamp = 'off';
    if (!LAUNCH_WHEN.some(x => x.id === s.launchWhen)) s.launchWhen = d.launchWhen;
    s.lyricSize = within(s.lyricSize, LYRIC_SIZE, d.lyricSize);
    s.themeEverywhere = !!s.themeEverywhere; s.launch = !!s.launch; s.present = !!s.present; s.presentLyrics = s.presentLyrics !== false;
    if (s.visualizer !== 'off' && !VISUALIZERS.some(v => v.id === s.visualizer)) s.visualizer = d.visualizer; s.padsLaunch = !!s.padsLaunch;
    s.human = tidyHumanizing(s.human);
    for (const k of ['midiIn', 'midiOut'] as const) s[k] = Object.fromEntries(Object.entries(s[k] ?? {}).filter(([, on]) => typeof on === 'boolean'));
    for (const row of ['chordRow', 'sectionRow', 'lyricRow'] as const) if (s[row] !== 'on' && s[row] !== 'off') s[row] = 'auto';
    if (s.faders !== 'shown') s.faders = 'tracks';
    for (const k of ['lineTracks', 'lineFolds', 'groupFolds', 'toolbarPins', 'toolbarLines'] as const) s[k] = keptIds(s[k]);
    s.takeShift = TAKE_SHIFTS.some(o => o.id === s.takeShift) ? s.takeShift : 0;
    s.aiModel = modelIdOf(s.aiModel); s.aiEffort = effortOf(s.aiEffort); s.assistantOpen = !!s.assistantOpen; s.aiWebSearch = !!s.aiWebSearch; s.aiNextSteps = s.aiNextSteps !== false;
    s.improveMidi = !!s.improveMidi; s.improveLevel = levelOf(s.improveLevel);
    s.controllerBar = !!s.controllerBar; s.controllerGuide = !!s.controllerGuide; s.midiShow = !!s.midiShow;
    s.newDrums = tidyDrumLayout(s.newDrums); s.rackTemplate = tidyTemplateRef(s.rackTemplate);
    s.moduleColors = tidyFamilyColors(s.moduleColors); s.oneModuleColor = !!s.oneModuleColor;
    if (!/^#[0-9a-f]{6}$/.test(s.moduleColor)) s.moduleColor = d.moduleColor;
    for (const k of ['cablePalette', 'trackPalette', 'sectionPalette'] as const) s[k] = tidyPalette(s[k]) ?? d[k];
    s.showCpu = !!s.showCpu; s.steadyAudio = !!s.steadyAudio; s.showCables = !!s.showCables; s.paused = !!s.paused; s.metronome = !!s.metronome; s.metronomeAlways = !!s.metronomeAlways; s.countIn = !!s.countIn; s.countInBars = s.countInBars === 2 ? 2 : 1; s.recordAuto = !!s.recordAuto; s.recordKnobs = !!s.recordKnobs; s.recordTakes = s.recordTakes === true; s.punchIn = !!s.punchIn; if (s.punchIn) s.recordAuto = false; s.smallFiles = !!s.smallFiles; s.linesFollow = !!s.linesFollow; s.padDrums = !!s.padDrums; s.midiPickup = !!s.midiPickup; s.rollScale = !!s.rollScale; s.rollDrums = !!s.rollDrums; s.followPlayhead = !!s.followPlayhead; s.mixer = !!s.mixer; s.showModules = !!s.showModules; s.showInstruments = !!s.showInstruments;
    return s;
  } catch { return d; }
}

/** The corrections a microphone take can be given, in milliseconds: earlier for a positive one. */
export const TAKE_SHIFTS: { id: number; label: string }[] = [-50, -20, 0, 10, 20, 30, 40, 60, 80, 100, 150, 200].map(ms => ({ id: ms, label: ms ? `${ms > 0 ? 'Earlier by' : 'Later by'} ${Math.abs(ms)} ms` : 'None' }));

/** How many tracks or rows of lines are remembered as open or folded: ids of songs no longer open stay, so the oldest go. */
export const MAX_LINE_VIEWS = 500;

/** A list of ids read back: strings only, the latest MAX_LINE_VIEWS. */
export const keptIds = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string').slice(-MAX_LINE_VIEWS) : []);

let current = load();
const listeners = new Set<() => void>();

/** The settings now. */
export const getSettings = () => current;

/** What a change switches off with it: a recording starts at the marked part or as one begins to play, not both. */
const turnedOff = ({ punchIn, recordAuto }: Partial<Settings>): Partial<Settings> => (punchIn ? { recordAuto: false } : recordAuto ? { punchIn: false } : {});

/** Changes some settings, keeps them in this browser and tells every listener. */
export function setSettings(change: Partial<Settings>) {
  current = { ...current, ...change, ...turnedOff(change) };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* storage unavailable */ }
  listeners.forEach(l => l());
}

/** Calls cb after every change. Returns a function that stops listening. */
export function subscribeSettings(cb: () => void) {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

/** The settings, re-rendering the component when they change. */
export const useSettings = () => useSyncExternalStore(subscribeSettings, getSettings);
