// Joins the assistant to the app: builds the description of the UI from the app's state (snapshot), gives the tools the app to read, and
// makes the one AssistantLoop the panel uses. App.tsx passes what it has; nothing here changes the app. See decision 11 of docs/ai-plan.md.
import { useLayoutEffect, useMemo, useState } from 'react';
import type { Engine } from '../../audio/Engine';
import { launchedText } from '../../core/launch';
import { allClips } from '../../core/slots';
import { measureLoad, measureParts, MOST_READ, renderToRead } from '../../audio/offline';
import { filesNamed } from '../../core/ai/conversation';
import { sampleName, storedSample, listSamples } from '../../audio/samples';
import { loadedTables } from '../../audio/loadedTables';
import { keptTables, waveOfSample } from '../wavetable/waveFile';
import { channelsOf, hitsOfSamples, soundAnalysis } from '../../audio/soundAnalysis';
import { ANALYSIS_TOOL, sampleLine } from '../../core/ai/analysisTool';
import type { ImprovedFile } from '../../core/ai/improve';
import { loopJump } from '../../core/analysis/soundFacts';
import { oneChannel } from '../../core/analysis/spectrogram';
import { soundFileFacts } from '../../core/soundFile';
import { sampleIds } from '../../core/subpatch';
import { isLoadedId } from '../../core/sampleId';
import { clipSamples } from '../../core/takeChoices';
import { offeredModels, usableModel } from '../../core/ai/models';
import { READ_TOOLS, runReadTool, type AppReader } from '../../core/ai/tools';
import { describeUi, type UiState } from '../../core/ai/uiState';
import { instrumentName } from '../../core/instrumentInfo';
import { barCount, trackName, type Song } from '../../core/song';
import { barBeat } from '../../core/songTime';
import { moduleLabel } from '../../core/ai/songReader';
import type { SubPath } from '../../core/subPath';
import type { Patch } from '../../core/types';
import { midiPorts } from '../midi';
import { getSettings, setSettings } from '../settings';
import type { History } from '../useHistory';
import { aiKey } from './aiKey';
import { assistantWay } from './assistantAccess';
import { claudePlan } from './claudePlan';
import { PlanAsker } from './planAsker';
import { EDIT_TOOLS, isEditTool } from '../../core/ai/editTools';
import { LIBRARY_TOOL } from '../../core/ai/libraryTools';
import { BOUNCE_TOOL } from '../../core/ai/bounceTool';
import { MATCH_TOOL } from '../../core/ai/matchTool';
import { DrumPreparer } from '../../ai/drumPreparer';
import { recordDrum } from '../../audio/drumRecorder';
import { InstrumentMatcher } from '../../ai/instrumentMatcher';
import { matchSound } from '../../audio/soundMatcher';
import { MEASURE_TOOL } from '../../core/ai/measureTool';
import { suggestionsAfter, suggestionsFor } from '../../core/ai/suggestions';
import type { Change } from '../../core/ai/operations';
import { AppControl, UI_TOOLS, type AppActions } from './appControl';
import { assistantPrompt, moduleTypeOf, readDocs } from '../../ai/guide';
import { SongImprover, type Improvement } from './improver';
import { libraryWork } from '../../ai/libraryWork';
import { SongEditor } from '../../ai/songEditor';
import { SongBouncer } from '../../ai/songBouncer';
import { bounceWork } from '../tracks/bounceWork';
import { SongMeasurer, type MeasureParts } from '../../ai/songMeasurer';
import { SoundAnalyst } from '../../ai/soundAnalyst';
import { deleteSaved } from '../deletions';
import { browserKept, savedHere } from './browserKept';
import { webSearchAccess } from './webSearchAccess';
import type { Approve } from '../../core/ai/toolOutcome';
import { AssistantLoop, type Streamer } from './assistantLoop';
import { attachments } from './attachmentStore';
import { conversation } from './conversationStore';
import { draft } from './draft';

/** What the app tells the assistant of itself. dialog: the title of the dialog open, if any; msg: the message shown now. */
export interface AppView {
  song: Song; trackId: string; root: Patch; here: SubPath; selected: readonly string[]; roll: string | null;
  dialog: string | null; audio: UiState['audio']; armed: string | null; history: History<Song>; engine: Engine; msg: string;
}

/** Which of the app's dialogs and windows is open, for the dialog's title. */
export interface OpenDialogs {
  /** Properties of something that is not in the song, over all others. */
  stored?: 'song' | 'instrument' | 'modules';
  settings: boolean; welcome: boolean; instrument: boolean; libraries: boolean; help: string | null; /** The view whose guide is open. */ guide?: string | null; presets: boolean; subPatch: boolean;
  midiFile?: 'midi' | 'tracker'; other: 'samples' | 'sample' | 'analyse' | 'share' | 'export' | 'song' | 'shareSong' | 'exportSong' | 'modifySong' | 'saveMidi' | 'templates' | 'saveTemplate' | null;
}

/** The titles of the dialogs App keeps in one state. */
const OTHER: Record<NonNullable<OpenDialogs['other']>, string> = {
  samples: 'Samples', sample: 'Sample properties', analyse: 'Analyse (a picture of a sound)', share: 'Share instrument', export: 'Export instrument audio', song: 'Song properties', shareSong: 'Share song', exportSong: 'Export song audio', modifySong: 'Modify the song with the assistant', saveMidi: 'Save MIDI file', templates: 'Rack templates', saveTemplate: 'Rack templates',
};

/** The title of the dialog open, the topmost first, or null. help: the name of the module whose documentation is open. */
export function openDialogTitle(d: OpenDialogs): string | null {
  if (d.stored) return d.stored === 'modules' ? 'Module properties' : d.stored === 'song' ? 'Song properties, of another song' : 'Instrument properties, of an instrument that is on no track';
  if (d.settings) return 'Settings';
  if (d.welcome) return 'Welcome';
  if (d.help) return `Documentation of ${d.help}`;
  if (d.guide) return `Guide of the view: ${d.guide}`;
  if (d.presets) return 'Module presets';
  if (d.subPatch) return 'Sub-patch: jacks and knobs';
  if (d.libraries) return 'Module libraries';
  if (d.midiFile) return d.midiFile === 'midi' ? 'Import MIDI file' : 'Import tracker file';
  if (d.instrument) return 'Instrument properties';
  return d.other ? OTHER[d.other] : null;
}

/** How long a tool waits for the app to draw its change, at most, in ms. */
const DRAW_WAIT = 300;

/** How many of the latest actions and messages the description holds. */
const RECENT = 5;

/** The state of the UI, from what the app gives. recentMessages: the messages shown lately, newest first. */
export function snapshot(a: AppView, recentMessages: readonly string[]): UiState {
  const s = getSettings(), t = a.engine.transport, bars = a.song;
  const track = a.song.tracks.find(x => x.id === a.trackId) ?? a.song.tracks[0];
  const armed = a.armed ? a.song.tracks.find(x => x.id === a.armed) : undefined;
  const rollOf = a.roll ? a.song.tracks.map(tr => ({ tr, c: allClips(tr).find(c => c.id === a.roll) })).find(x => x.c) : undefined;
  const loop = a.song.loop && !a.song.loop.off ? `${barBeat(a.song.loop.start, bars)} to ${barBeat(a.song.loop.end, bars)}` : null;
  return {
    song: { name: a.song.name?.trim() || 'Untitled song', tracks: a.song.tracks.length, bars: barCount(a.song), bpm: Math.round(t.bpm), beatsPerBar: a.song.beatsPerBar, barChanges: a.song.meters?.length ?? 0 },
    transport: { playing: t.playing, position: barBeat(t.position(), bars), loop, armed: armed ? trackName(armed) : null, countingIn: t.playing && t.countIn > 0 && t.position() < (t.startsAt ?? 0), recording: a.engine.recorder.state().recording },
    view: { shown: s.view, mixer: s.mixer, launch: s.launch, present: s.present }, launched: launchedText(t.launcher.state(), a.song) || undefined,
    track: { id: track.id, name: trackName(track), instrument: instrumentName(a.root), subPatch: a.here.names(a.root) },
    selectedModules: (a.here.in(a.root)?.modules ?? []).filter(m => a.selected.includes(m.id)).map(m => ({ id: m.id, name: moduleLabel(m) })),
    pianoRoll: rollOf?.c ? { track: trackName(rollOf.tr), at: barBeat(rollOf.c.start, bars), ...(rollOf.c.kind === 'audio' ? { recording: true } : {}) } : null,
    dialog: a.dialog,
    palettes: { modules: s.showModules, instruments: s.showInstruments },
    audio: a.audio,
    midiInputs: midiPorts.status().ports.filter(p => p.on).map(p => p.device.port),
    settings: { theme: s.theme, recordKnobs: s.recordKnobs, punchIn: s.punchIn, metronome: s.metronome, countIn: s.countIn, countInBars: s.countInBars, metronomeAlways: s.metronomeAlways, recordAuto: s.recordAuto, followPlayhead: s.followPlayhead, linesFollow: s.linesFollow, recordSnap: s.recordSnap },
    recentActions: a.history.recent(RECENT),
    recentMessages: [...recentMessages],
    nextSteps: s.aiNextSteps,
  };
}

/** Asks Claude through the SDK, loaded only now, with the key held at the moment of asking. */
const stream: Streamer = async (params, signal, onText) => (await import('./claudeClient')).streamWith(() => aiKey.key())(params, signal, onText);

/** The app as it was at the latest render, and the messages it showed lately: what the loop reads when it asks and runs tools. */
class AppBridge {
  #view: AppView | null = null;
  #actions: AppActions | null = null;
  #messages: string[] = [];
  #waiting: (() => void)[] = [];

  /** Takes the app as it is now, and what it gives to change it; called after each render. */
  update(view: AppView, actions: AppActions) {
    if (view.msg && view.msg !== this.#messages[0]) this.#messages = [view.msg, ...this.#messages.filter(m => m !== view.msg)].slice(0, RECENT);
    this.#view = view;
    this.#actions = actions;
    const done = this.#waiting;
    this.#waiting = [];
    done.forEach(fn => fn());
  }

  /** Resolves after the next render, or after a moment if a change drew nothing (as a setting already so). */
  rendered = () => new Promise<void>(resolve => {
    this.#waiting.push(resolve);
    setTimeout(resolve, DRAW_WAIT);
  });

  /** The app as last given. */
  get view(): AppView {
    if (!this.#view) throw new Error('The assistant was asked before the app was shown.');
    return this.#view;
  }

  /** What App gives to change it, as of the latest render. */
  get actions(): AppActions {
    if (!this.#actions) throw new Error('The assistant was asked before the app was shown.');
    return this.#actions;
  }

  /** The state of the UI now. */
  ui = () => snapshot(this.view, this.#messages);

  /** What the tools read. */
  readonly reader: AppReader = {
    song: () => this.view.song,
    shownTrack: () => this.view.trackId,
    ui: this.ui,
    rack: () => ({ patch: this.view.here.in(this.view.root) ?? this.view.root, selected: this.view.selected }),
    docs: readDocs,
    attached: attachments,
    saved: () => savedHere.all(),
    sampleName,
  };

  /** What changes the UI. */
  readonly control = new AppControl({
    world: () => ({ song: this.view.song, shownTrack: this.view.trackId, path: this.view.here, moduleType: moduleTypeOf }),
    actions: () => this.actions,
    describe: () => describeUi(this.ui()),
    rendered: this.rendered,
  });

  /** What changes the song. */
  readonly editor = new SongEditor({
    song: () => this.view.song,
    shownTrack: () => this.view.trackId,
    world: () => ({ instrument: (name, example) => savedHere.instrument(name, example), moduleType: moduleTypeOf, sample: key => savedHere.sample(key), melody: id => soundAnalysis.melodyKnown(id), music: id => soundAnalysis.musicKnown(id), drums: id => soundAnalysis.drumsKnown(id), hits: id => soundAnalysis.hitsKnown(id), levels: id => soundAnalysis.levelsKnown(id), waves: waveOfSample, trackPalette: getSettings().trackPalette, cablePalette: getSettings().cablePalette, newDrums: getSettings().newDrums }),
    setSong: (s, label) => this.actions.changeSong(() => s, label),
    openTransaction: () => this.actions.openTransaction(),
    commit: label => this.actions.commit(label),
    rendered: this.rendered,
  });

  /** Plays bars silently, at the sample rate the song plays with. */
  readonly #render: MeasureParts['render'] = (s, at, tracks, cancelled) => renderToRead(s, at, tracks, { sampleRate: this.view.engine.ctx.sampleRate, cancelled });

  /** What analyses samples and tracks. */
  readonly analyst = new SoundAnalyst({
    render: this.#render, now: () => performance.now(), list: listSamples,
    melody: id => soundAnalysis.melody(this.view.engine.ctx, id),
    music: id => soundAnalysis.musicOf(this.view.engine.ctx, id),
    drums: id => soundAnalysis.drums(this.view.engine.ctx, id),
    waves: async id => !!keptTables().some(s => s.id === id) || loadedTables.find(this.view.engine.ctx, id),
    facts: ({ channels, rate }) => soundAnalysis.factsOf([...channels], rate),
    sound: (id, from, to) => soundAnalysis.sound(this.view.engine.ctx, id, from, to),
    likeness: (to, of, passage) => soundAnalysis.likeness(to, of, passage),
    sample: async (id, loop) => {
      const found = await soundAnalysis.sample(this.view.engine.ctx, id), bytes = storedSample(id)?.bytes;
      if (!found) return null;
      const jump = loop && loopJump(oneChannel(channelsOf(found.buffer)), { from: Math.round(loop.from * found.scale), to: Math.round(loop.to * found.scale) });
      return { id, name: sampleName(id) ?? id, rate: bytes && soundFileFacts(bytes)?.rate, facts: found.facts, jump };
    },
  });

  /** What measures the song. */
  readonly measurer = new SongMeasurer({
    render: this.#render, most: MOST_READ,
    load: (p, steady) => measureLoad(p, this.view.engine.ctx.sampleRate, steady),
    loads: (whole, parts) => measureParts(whole, parts, this.view.engine.ctx.sampleRate),
    now: () => performance.now(),
  });

  /** What records instruments for the drums of a kit. */
  readonly drums = new DrumPreparer({ instrument: (name, example) => savedHere.instrument(name, example), record: d => recordDrum(this.view.engine.ctx, d) });

  /** What matches instruments to samples. */
  readonly matcher = new InstrumentMatcher({
    list: listSamples, now: () => performance.now(), instrument: name => savedHere.instrument(name),
    sound: (id, from, to) => soundAnalysis.sound(this.view.engine.ctx, id, from, to),
    match: (asked, more) => matchSound(asked, this.view.engine.ctx.sampleRate, more),
  }, this.editor, () => this.view.song);

  /** What turns clips and tracks into recordings. */
  readonly bouncer = new SongBouncer(bounceWork(() => this.view.engine), this.editor, () => this.view.song, ids => hitsOfSamples(this.view.engine.ctx, ids));

  /**
   * Runs any of the assistant's tools; approve asks the user's yes for what cannot be undone. While a song is improved, only those that read
   * it and change it: nobody asked for anything else.
   */
  runTool = (name: string, input: unknown, approve: Approve, signal: AbortSignal) =>
    // After a reload the files are read back only now
    (name === 'read_file' ? attachments.ready().then(() => runReadTool(this.reader, name, input)) : this.#run(name, input, approve, signal));

  #run = (name: string, input: unknown, approve: Approve, signal: AbortSignal) =>
    (this.editor.ruled && (AppControl.owns(name) || name === LIBRARY_TOOL.name || name === BOUNCE_TOOL.name) ? { text: `${name} cannot be used while a song just opened is modified.`, error: true }
      : AppControl.owns(name) ? this.control.run(name, input, approve)
      : isEditTool(name) ? this.drums.prepare(input, signal).then(no => no ?? this.editor.run(name, input))
        : name === LIBRARY_TOOL.name ? this.editor.apply(() => libraryWork(input, {
          song: () => this.view.song, shownTrack: () => this.view.trackId, kept: browserKept, remove: deleteSaved,
          record: (d, label) => this.actions.record(d, label), loadSong: s => this.actions.loadSong(s),
        }))
          : name === MEASURE_TOOL.name ? this.measurer.run(this.view.song, input, signal)
          : name === MATCH_TOOL.name ? this.matcher.run(input, signal)
          : name === BOUNCE_TOOL.name ? this.bouncer.run(input, signal)
          : name === ANALYSIS_TOOL.name ? this.analyst.run(this.view.song, input, signal)
            : runReadTool(this.reader, name, input));

  /** Shows in the app what a change names: its clip in the piano roll or the recording editor, or its module on the rack, or its track. A change undone since shows nothing. */
  show = (c: Change) => {
    const input = c.clip && this.view.song.tracks.some(t => allClips(t).some(x => x.id === c.clip)) ? { pianoRoll: c.clip }
      : c.module ? { track: c.track, subPatch: c.path ?? [], showModule: c.module } : { track: c.track, view: getSettings().view === 'instrument' ? 'split' : undefined };
    void this.control.run('set_ui', input);
  };
}

/** The most samples of a tracker file told in the first pass. */
const MAX_SAMPLES_TOLD = 48;

/** Every tool, in a fixed order so that the start of each request stays cached. */
const TOOLS = [...READ_TOOLS, ...UI_TOOLS, ...EDIT_TOOLS, LIBRARY_TOOL, MEASURE_TOOL, ANALYSIS_TOOL, BOUNCE_TOOL, MATCH_TOOL];

/** The model chosen in Settings, or the best one offered if the account does not list it. Without a key every model is offered. */
function modelNow() {
  const state = aiKey.state;
  return usableModel(getSettings().aiModel, offeredModels(state.status === 'ready' ? state.models : null));
}

/** The assistant: its loop, and what shows a change it made. */
export interface Assistant { loop: AssistantLoop; show(c: Change): void; /** What to suggest asking, for what the user sees now. */ suggest(): string[];
  /** What to suggest after an answer that offered no next steps itself. */ suggestAfter(changed: boolean): string[];
  /** Opens the panel and improves the song at hand, or one just opened from a MIDI or tracker file, given as it was opened. */ improve(opened: Song, how: Improvement): void }

/** The assistant's loop, made once, reading the app as it is at each question and tool call. */
export function useAssistant(app: AppView, actions: AppActions): Assistant {
  // Given the app at once, as the panel may be drawn along with the app's first render
  const [bridge] = useState(() => { const b = new AppBridge(); b.update(app, actions); return b; });
  useLayoutEffect(() => bridge.update(app, actions));
  const [loop] = useState(() => new AssistantLoop({
    stream, store: conversation,
    runTool: bridge.runTool,
    ended: () => { bridge.editor.ended(); void attachments.keepOnly(filesNamed(conversation.get())); },
    unread: (text, files) => draft.add(text, files),
    attached: files => attachments.add(files),
    files: attachments,
    webSearchRefused: () => webSearchAccess.refuse(),
    describeUi: () => describeUi(bridge.ui()),
    settings: () => {
      const s = getSettings();
      return { model: modelNow(), effort: s.aiEffort, system: assistantPrompt(), tools: TOOLS, webSearch: s.aiWebSearch && !webSearchAccess.refused };
    },
    plan: () => {
      const sample = claudePlan.sampler, state = claudePlan.state;
      if (assistantWay() !== 'plan' || !sample || state.status !== 'ready') return null;
      return new PlanAsker(sample, () => ({ model: modelNow(), effort: getSettings().aiEffort, system: assistantPrompt(), tools: TOOLS, maxTools: state.maxTools, maxPictures: state.maxPictures }),
        () => claudePlan.lost());
    },
  }));
  return useMemo(() => {
    const improver = new SongImprover({ loop, editor: bridge.editor, song: () => bridge.view.song, rendered: bridge.rendered, instruments: () => savedHere.instrumentList(),
      samples: async (song, file) => {
        const ofSong = (f: ImprovedFile) => f === 'song' || f === 'recording';
        // Of the song at hand only what the user recorded or loaded: the app's own samples have names that tell
        const ids = song.tracks.flatMap(t => [...sampleIds(t.instrument), ...(ofSong(file) ? allClips(t).flatMap(clipSamples) : [])]).filter(id => !ofSong(file) || isLoadedId(id));
        return (await bridge.analyst.facts([...new Set(ids)].slice(0, MAX_SAMPLES_TOLD))).map(sampleLine);
      } });
    return {
      loop, show: bridge.show, suggest: () => suggestionsFor(bridge.ui()), suggestAfter: changed => suggestionsAfter(bridge.ui(), changed),
      improve: (opened, how) => { setSettings({ assistantOpen: true }); void improver.improve(opened, how); },
    };
  }, [loop, bridge]);
}
