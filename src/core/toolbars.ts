// Every toolbar of the app and what is in it, in the order it stands there. The toolbars draw from this (ui/toolbar.tsx), and Settings lists it
// (ui/toolbarSettings.tsx), so that both have the same names and order.

/** One thing in a toolbar, which may be a few controls that are of use only together, such as Undo and Redo. */
export interface ToolDef {
  id: string;
  name: string;
  /** How often it is used: when room runs out, the lowest leaves first. */
  rank: number;
  /** Items beside each other with the same group stand close together; there is an empty space between groups. */
  group: string;
  /** Whether the control says its name itself, so that the ⋯ menu need not. */
  named?: boolean;
  /** Whether it stands at the right. All that follow do too. */
  end?: boolean;
}

/** One toolbar. */
interface ToolbarDef { label: string; items: readonly ToolDef[] }

/** The toolbars, by the ids that pins are kept under: an id must stay as it is once it is out. */
export const TOOLBARS = {
  main: { label: 'Main', items: [
    { id: 'undo', name: 'Undo and redo', rank: 80, group: 'undo' },
    { id: 'view', name: 'View', rank: 90, group: 'view' },
    { id: 'select', name: 'Select', rank: 75, group: 'select', named: true },
    { id: 'play', name: 'Play and pause', rank: 100, group: 'song' },
    { id: 'record', name: 'Record', rank: 70, group: 'song' },
    { id: 'metronome', name: 'Metronome', rank: 55, group: 'song' },
    { id: 'loop', name: 'Loop', rank: 50, group: 'song' },
    { id: 'place', name: 'Where the song is', rank: 60, group: 'place' },
    { id: 'tempo', name: 'Tempo', rank: 40, group: 'place' },
    { id: 'mixer', name: 'Mixer', rank: 45, group: 'mixer', named: true },
    { id: 'lyrics', name: 'Present', rank: 42, group: 'mixer', named: true },
    { id: 'line', name: 'Back to the line', rank: 65, group: 'mixer', named: true },
    { id: 'cpu', name: 'CPU meter', rank: 10, group: 'cpu', named: true, end: true },
  ] },
  tracks: { label: 'Tracks', items: [
    { id: 'menu', name: 'Song menu', rank: 100, group: 'menu', named: true },
    { id: 'launch', name: 'Launch', rank: 85, group: 'listen', named: true, end: true },
    { id: 'autoscroll', name: 'Auto-scroll', rank: 75, group: 'listen', named: true, end: true },
    { id: 'bar', name: 'Bar', rank: 40, group: 'time', named: true, end: true },
    { id: 'swing', name: 'Swing', rank: 20, group: 'time', named: true, end: true },
    { id: 'key', name: 'Key', rank: 50, group: 'time', named: true, end: true },
    { id: 'sections', name: 'Sections', rank: 35, group: 'rows', named: true, end: true },
    { id: 'chords', name: 'Chords', rank: 30, group: 'rows', named: true, end: true },
    { id: 'lyrics', name: 'Lyric row', rank: 26, group: 'rows', named: true, end: true },
    { id: 'lines', name: 'Lines follow', rank: 28, group: 'rows', named: true, end: true },
    { id: 'quantize', name: 'Record snap', rank: 25, group: 'grid', named: true, end: true },
    { id: 'snap', name: 'Snap', rank: 60, group: 'grid', named: true, end: true },
    { id: 'zoom', name: 'Zoom', rank: 70, group: 'zoom', end: true },
  ] },
  launch: { label: 'Launching clips', items: [
    { id: 'stop', name: 'Stop the clips', rank: 100, group: 'play', named: true },
    { id: 'back', name: 'Back to the timeline', rank: 95, group: 'play', named: true },
    { id: 'when', name: 'Start', rank: 70, group: 'when', named: true },
    { id: 'pads', name: 'Pads launch', rank: 50, group: 'when', named: true },
    { id: 'says', name: 'What plays', rank: 60, group: 'says', named: true },
    { id: 'put', name: 'Put into the song', rank: 90, group: 'put', named: true, end: true },
    { id: 'make', name: 'Scenes from the sections', rank: 55, group: 'scenes', named: true, end: true },
    { id: 'scene', name: 'New scene', rank: 80, group: 'scenes', named: true, end: true },
  ] },
  rack: { label: 'Instrument', items: [
    { id: 'menu', name: 'Instrument menu', rank: 100, group: 'menu', named: true },
    { id: 'switches', name: 'Track switches', rank: 90, group: 'track', named: true, end: true },
    { id: 'mix', name: 'Volume and pan', rank: 85, group: 'track', named: true, end: true },
    { id: 'zoom', name: 'Zoom', rank: 70, group: 'zoom', end: true },
    { id: 'cables', name: 'Cables', rank: 80, group: 'cables', named: true, end: true },
  ] },
  roll: { label: 'Piano roll', items: [
    { id: 'close', name: 'Close', rank: 100, group: 'clip' },
    { id: 'clip', name: 'Name of the clip', rank: 40, group: 'clip', named: true },
    { id: 'play', name: 'Play and record', rank: 95, group: 'play' },
    { id: 'others', name: 'Solo', rank: 50, group: 'play' },
    { id: 'select', name: 'Select', rank: 72, group: 'write', named: true },
    { id: 'takes', name: 'Takes', rank: 66, group: 'write', named: true },
    { id: 'step', name: 'Step', rank: 62, group: 'write', named: true },
    { id: 'drums', name: 'Drum view', rank: 68, group: 'write', named: true },
    { id: 'stamp', name: 'Chord', rank: 58, group: 'write', named: true },
    { id: 'says', name: 'Selected notes', rank: 30, group: 'says', named: true },
    { id: 'link', name: 'Linked clips', rank: 48, group: 'says', named: true },
    { id: 'follow', name: 'Follows the chords', rank: 45, group: 'says', named: true },
    { id: 'velocity', name: 'Velocity', rank: 70, group: 'velocity', named: true, end: true },
    { id: 'lane', name: 'Lane', rank: 60, group: 'grid', named: true, end: true },
    { id: 'snap', name: 'Snap', rank: 80, group: 'grid', named: true, end: true },
    { id: 'scale', name: 'Scale', rank: 55, group: 'grid', named: true, end: true },
    { id: 'quantize', name: 'Quantize', rank: 65, group: 'grid', named: true, end: true },
    { id: 'humanize', name: 'Humanize', rank: 52, group: 'grid', named: true, end: true },
    { id: 'zoom', name: 'Zoom', rank: 75, group: 'zoom', end: true },
  ] },
  recording: { label: 'Recording editor', items: [
    { id: 'close', name: 'Close', rank: 100, group: 'clip' },
    { id: 'clip', name: 'Name of the recording', rank: 40, group: 'clip', named: true },
    { id: 'play', name: 'Play', rank: 95, group: 'play' },
    { id: 'others', name: 'Solo', rank: 50, group: 'play' },
    { id: 'part', name: 'Select part', rank: 91, group: 'cut', named: true },
    { id: 'split', name: 'Split', rank: 90, group: 'cut', named: true },
    { id: 'hits', name: 'Hits', rank: 88, group: 'cut', named: true },
    { id: 'says', name: 'Length and place', rank: 71, group: 'says', named: true },
    { id: 'volume', name: 'Volume', rank: 70, group: 'piece', named: true, end: true },
    { id: 'transpose', name: 'Transpose', rank: 65, group: 'piece', named: true, end: true },
    { id: 'back', name: 'Backwards', rank: 55, group: 'piece', named: true, end: true },
    { id: 'tempo', name: 'Tempo', rank: 60, group: 'piece', named: true, end: true },
    { id: 'snap', name: 'Snap', rank: 80, group: 'grid', named: true, end: true },
    { id: 'lane', name: 'Lane', rank: 72, group: 'grid', named: true, end: true },
    { id: 'zoom', name: 'Zoom', rank: 85, group: 'zoom', end: true },
  ] },
} as const satisfies Record<string, ToolbarDef>;

/** The id of a toolbar, and of an item in one. */
export type ToolbarId = keyof typeof TOOLBARS;
export type ToolId<B extends ToolbarId> = typeof TOOLBARS[B]['items'][number]['id'];

/** The ids of all toolbars, in the order Settings lists them. */
export const TOOLBAR_IDS = Object.keys(TOOLBARS) as ToolbarId[];

/** What an item goes by in the list of pins, as "tracks.snap". */
export const pinKey = (bar: ToolbarId, item: string) => `${bar}.${item}`;
