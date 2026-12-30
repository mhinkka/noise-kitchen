// The assistant's tools that read the app (Command pattern: a name, a JSON schema, and what it does), and the check of each input
// before it runs: with eager input streaming the API does not check inputs itself, and a cut-off input can still parse. The app is read
// through AppReader (a Facade that ui/ai/useAssistant.ts gives), so the tools are tested without React. See "The tools" in docs/ai-plan.md.
import type { BetaTool } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { readAttached, type Attached } from './attachments';
import { clipsPlay } from './playedAt';
import { describeInstrument, describePatch, moduleLabel, readSongPart, type NameOfSample } from './songReader';
import { describeUi, type UiState } from './uiState';
import { trackName, type Song } from '../song';
import { ToolInputError, trackIn } from './toolInput';
import type { Patch } from '../types';

/** What the tools read of the app. */
export interface AppReader {
  song(): Song;
  /** The id of the track whose instrument is on the rack. */
  shownTrack(): string;
  ui(): UiState;
  /** The modules on the rack now (inside the sub-patch opened, if any) and the ids of those selected. */
  rack(): { patch: Patch; selected: readonly string[] };
  /** A module's documentation by its type or name, a section of the user guide by its heading, or the lists of both. */
  docs(module: string | null, topic: string | null): unknown;
  /** The files attached to the conversation: one by its name, and the names of all. */
  attached: { get(name: string): Attached | undefined; readonly names: readonly string[] };
  sampleName: NameOfSample;
  /** The songs, instruments and samples saved in this browser, the examples, and the module libraries. */
  saved(): unknown;
}

/** The longest result sent back, in characters, so that one answer does not fill the conversation. */
export const MAX_RESULT = 24_000;

/** An input property that may be left out. */
const optional = (type: 'string' | 'boolean' | 'number', description: string) => ({ type, description });

/** The tools, in a fixed order so that the request's start stays the same and is cached. */
export const READ_TOOLS: BetaTool[] = [
  {
    name: 'read_app', eager_input_streaming: true,
    description: 'The state of the UI in more detail than the description sent with each message: every module on the rack now with its knob values as shown, the cables, and what is selected.',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'read_song', eager_input_streaming: true,
    description: 'The song: name, tempo, bars, loop and every track with its number (as its head shows it, from the top), instrument, volume, pan, sends, group, whether it is frozen, and clips (summarised). Give a track (its id or name) to see all its clips, and a clip id to see its notes, some hundreds at a time.',
    input_schema: {
      type: 'object', additionalProperties: false,
      properties: { track: optional('string', 'A track id or name, for all its clips.'), clip: optional('string', 'A clip id, for its notes.'), notesFrom: optional('number', 'With a clip of many notes: the number of the first note to list, from 1.') },
    },
  },
  {
    name: 'read_instrument', eager_input_streaming: true,
    description: 'A track’s instrument: its modules with their knob values as shown, the samples that SAMPLER and MULTI play, the drums of a KIT that do not sound as usual, and its cables; and which notes the track’s clips play on it, for how long and how hard. Without a track, the one on the rack.',
    input_schema: {
      type: 'object', additionalProperties: false,
      properties: { track: optional('string', 'A track id or name.'), openSubPatches: optional('boolean', 'Also list the modules inside sub-patches.') },
    },
  },
  {
    name: 'read_docs', eager_input_streaming: true,
    description: 'Documentation: a module’s (by type or name, such as VCF), with what each knob and jack does, or a section of the user guide by its heading. With neither, the lists of modules and of sections.',
    input_schema: {
      type: 'object', additionalProperties: false,
      properties: { module: optional('string', 'A module type or name.'), topic: optional('string', 'A heading of the user guide.') },
    },
  },
  {
    name: 'list_saved', eager_input_streaming: true,
    description: 'The songs, instruments and samples (by category, with their ids) saved in this browser, the example songs and instruments, and the module libraries installed.',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'read_file', eager_input_streaming: true,
    description: 'A file the user attached to this conversation, by its name. Of a song or MIDI file: an overview, or give a track (its id or name in the file) to see all its clips, or a clip id to see its notes. Of a text: a piece of it, from the character given. It is not part of the open song: copy notes with edit_song.',
    input_schema: {
      type: 'object', additionalProperties: false, required: ['file'],
      properties: {
        file: { type: 'string', description: 'The name of the attached file.' },
        track: optional('string', 'A track id or name in the file, for all its clips.'), clip: optional('string', 'A clip id in the file, for its notes.'), notesFrom: optional('number', 'With a clip of many notes: the number of the first note to list, from 1.'),
        instrument: optional('boolean', 'With a track of a song file: its instrument instead of its clips.'),
        from: optional('number', 'Of a text: the character to read from.'),
      },
    },
  },
];

/** A tool's input once checked: each name of its schema with a value of its type, or null when left out. */
type Checked = Record<string, string | boolean | number | null>;

/** A text of a checked input, or undefined when left out. */
const said = (v: Checked[string]) => (v === null ? undefined : String(v));

/** Checks an input against its tool's schema: an object with only the properties listed, each of its type. */
export function checkInput(name: string, input: unknown): { ok: true; value: Checked } | { ok: false; error: string } {
  const tool = READ_TOOLS.find(t => t.name === name);
  if (!tool) return { ok: false, error: `There is no tool called ${name}.` };
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: 'The input must be an object.' };
  const props = (tool.input_schema.properties ?? {}) as Record<string, { type: string }>, value: Checked = {};
  for (const [k, v] of Object.entries(input)) {
    if (!(k in props)) return { ok: false, error: `${name} takes no “${k}”.` };
    if (v !== null && typeof v !== props[k].type) return { ok: false, error: `“${k}” must be a ${props[k].type}.` };
  }
  for (const k of Object.keys(props)) value[k] = (input as Checked)[k] ?? null;
  return { ok: true, value };
}

/** What a tool returns for a checked input. */
function run(app: AppReader, name: string, i: Checked): unknown {
  const s = app.song();
  const trackOf = (key: Checked[string]) => (key === null ? s.tracks.find(t => t.id === app.shownTrack()) ?? s.tracks[0] : trackIn(s, String(key)));
  switch (name) {
    case 'read_app': {
      const { patch, selected } = app.rack();
      return { description: describeUi(app.ui()), rack: describePatch(patch, false, app.sampleName), selected: patch.modules.filter(m => selected.includes(m.id)).map(moduleLabel) };
    }
    case 'read_song': return readSongPart(s, { track: said(i.track), clip: said(i.clip), notesFrom: Number(i.notesFrom ?? 1) });
    case 'read_instrument': {
      const t = trackOf(i.track);
      return { track: trackName(t), trackId: t.id, clipsPlay: clipsPlay(s, t), ...describeInstrument(t.instrument, i.openSubPatches === true, app.sampleName) };
    }
    case 'read_docs': return app.docs(i.module as string | null, i.topic as string | null);
    case 'list_saved': return app.saved();
    case 'read_file': {
      const name = said(i.file) ?? '', f = app.attached.get(name), { names } = app.attached;
      if (!f) throw new ToolInputError(`No file “${name}” is attached. ${names.length ? `These are: ${names.map(n => `“${n}”`).join(', ')}.` : 'None are kept: ask the user to attach it again.'}`);
      return readAttached(f, { track: said(i.track), clip: said(i.clip), notesFrom: Number(i.notesFrom ?? 1), instrument: i.instrument === true, from: Number(i.from ?? 0) });
    }
    default: throw new ToolInputError(`There is no tool called ${name}.`);
  }
}

/** Runs a tool: its result as text, cut at MAX_RESULT, and whether it failed (an input that is wrong, said so that Claude can correct it). */
export function runReadTool(app: AppReader, name: string, input: unknown): { text: string; error: boolean } {
  const checked = checkInput(name, input);
  if (!checked.ok) return { text: checked.error, error: true };
  try {
    const text = JSON.stringify(run(app, name, checked.value));
    return { text: text.length > MAX_RESULT ? `${text.slice(0, MAX_RESULT)}… (cut: ask for less, such as one track or clip)` : text, error: false };
  } catch (e) {
    if (e instanceof ToolInputError) return { text: e.message, error: true };
    throw e;
  }
}
