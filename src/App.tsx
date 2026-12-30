import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useLatest, useRaf } from './ui/hooks';
import { useSong } from './ui/useSong';
import { hasLines } from './core/automation';
import { freshIds, makeModule, recheckTypes, uid } from './core/patch';
import { asChosen, instrumentName, ownInstrument, UNTITLED, withInfo, type ExampleInfo, type FoundModules, type InstrumentInfo } from './core/instrumentInfo';
import { clearScene, recallScene, storeScene } from './core/scenes';
import { bypassedSignal, setBypass } from './core/bypass';
import { copyTrack } from './core/trackCopy';
import { withKitStarted, withStartLayout } from './core/drumLayout';
import { appClipboard, only } from './ui/appClipboard';
import { pasteItems } from './ui/copyEntries';
import { copyInstrument, copySong } from './ui/copyThing';
import { usePasting } from './ui/usePasting';
import type { ThingOf } from './core/pasted';
import { isAudioClip } from './core/audioClips';
import { isOn, membersOf } from './core/groups';
import { isEffectTrack } from './core/sends';
import { makeGroup } from './core/groupTrack';
import { addedTrack, addTrack, addTrackAfter, duplicateTrack, engineId, pasteTrack, removeTrack, songFromPatch, swapInstrument, trackName, updateInstrument, updateInstruments, type Song, type Track } from './core/song';
import { defOf, editSub, flatJack, flatten, hasSubs, makeSub, moduleName, specOf, ungroup } from './core/subpatch';
import { addedModules } from './core/undoLabels';
import type { UndoStack } from './core/undoStack';
import { UndoButtons, useToldUndo } from './ui/undoButtons';
import { useAssistantWay } from './ui/ai/assistantAccess';
import { AssistantDock } from './ui/ai/assistantDock';
import { AssistantVeil } from './ui/ai/assistantVeil';
import type { Improvement } from './ui/ai/improver';
import { ModifyDialog } from './ui/ai/modifyDialog';
import { HelpShown } from './ui/helpShown';
import { openHelp, toggleModuleHelp, useOpenHelp } from './ui/openHelp';
import { guideOf } from './core/viewGuides';
import { openDialogTitle, useAssistant } from './ui/ai/useAssistant';
import { getDef } from './modules';
import { mapLevels, SubPath } from './core/subPath';
import { useSubView } from './ui/useSubView';
import { SubNav } from './ui/subNav';
import { categorizeSong, describeSong, freshSong, ownSong, renameSong, songName } from './core/songShare';
import { onlyArranges } from './core/rackRows';
import { withNoteText } from './core/noteText';
import type { Cable, End, ModType, ModuleState, Patch } from './core/types';
import { Engine } from './audio/Engine';
import { addSample, onSampleSounds, sampleName } from './audio/samples';
import type { Actions } from './ui/context';
import { Defs } from './ui/controls';
import { ModuleMenu, subMenu, type ModMenuItem } from './ui/moduleMenu';
import { makeClip, pasteClip, type Clip as CopiedModules } from './core/clipboard';
import { hasMidiMaps, MidiMapper, type Learn } from './ui/midiMap';
import { assignMidi, clearMidiCc, removeMidi, setKnobs as setKnobsIn } from './core/moduleOps';
import { withPalette, type Colored } from './core/applyPalette';
import { useThemeEverywhere } from './ui/themeEverywhere';
import { polyLayout, wideJacks, type PolyLayout } from './core/poly';
import { InstrumentDialog } from './ui/instrumentDialog';
import { instrumentStore, instrumentWaits } from './ui/library';
import { savedSongs, songWaits, upToDate } from './ui/songLibrary';
import { backToOriginal, useOriginals } from './ui/originals';
import { counterpartsAt } from './core/originalInstrument';
import { SongDialog } from './ui/songDialog';
import { SongExportDialog } from './ui/exportSong';
import { MidiExportDialog } from './ui/midiExport/midiExportDialog';
import { MidiDialog } from './ui/midiImport/midiDialog';
import { useMidiImport } from './ui/midiImport/useMidiImport';
import { TrackerDialog } from './ui/trackerImport/trackerDialog';
import { soundOn } from './ui/soundOn';
import type { SongActions } from './ui/songMenu';
import { presetNamed, type Preset } from './presets';
import { Logo } from './ui/logo';
import { APP_NAME, SLOGAN } from './ui/slogan';
import { ShareDialog, ShareSongDialog } from './ui/share';
import { AnalyseDialog } from './ui/analysis/analyseDialog';
import type { AnalyseSubject } from './ui/analysis/subject';
import { withSampleTrack } from './core/rebuilt';
import { sampleTake } from './ui/tracks/audioTakes';
import { MatchDialog } from './ui/match/matchDialog';
import { RebuildDialog, type RebuildSubject } from './ui/tracks/rebuildDialog';
import { SampleDialog } from './ui/samples/sampleDialog';
import { SamplesDialog } from './ui/samples/samplesDialog';
import { PresetDialog } from './ui/presetDialog';
import { openedBy, type Stored } from './ui/properties/stored';
import { StoredDialogs } from './ui/properties/storedDialogs';
import type { TipOpens } from './ui/properties/tipOpens';
import { CableMenu } from './ui/cableMenu';
import { TrackPatchMenu } from './ui/trackPatchMenu';
import { patchFromTrack } from './core/trackPatch';
import { nextCableColor, recolorCable } from './core/cableOps';
import { findNotes } from './ui/multi/findNotes';
import { loadZones } from './ui/multi/loadZones';
import { EMPTY_MULTI, sanitizeMulti } from './core/multi';
import { keptWave } from './core/wavetable';
import { applyPreset, hasPresets } from './core/modulePresets';
import { SubEditor, type SubChange } from './ui/subEditor';
import { deleteSaved, onDeletion } from './ui/deletions';
import { isSavedSub, savedSubs, saveSub } from './ui/subLibrary';
import { LibrariesDialog } from './ui/librariesDialog';
import { SettingsDialog } from './ui/settingsDialog';
import { keptText, useKeptScroll, useLeft } from './ui/viewMemory';
import { getSettings, setSettings, useSettings, type View } from './ui/settings';
import { keysIn } from './ui/shortcuts';
import { FrozenNote } from './ui/frozen';
import { useFrozenTracks } from './ui/useFrozenTracks';
import { freezeTrack, whyNotFreeze } from './core/freeze';
import { LoadMeter, TrackLoad } from './ui/loadMeter';
import { loadTiming } from './ui/loadTiming';
import { useTrackLoads } from './ui/useTrackLoads';
import { ExportDialog } from './ui/exportAudio';
import { InstrumentMenu, type LoadInstrument, type MenuAction } from './ui/presetMenu';
import { ModulePalette } from './ui/modulePalette';
import { WithPalette } from './ui/palette';
import { Panel } from './ui/Panel';
import type { Lift } from './ui/lift';
import { Tooltip } from './ui/tooltip';
import { rackScale, useRackZoom } from './ui/zoom';
import { RackBar } from './ui/rackBar';
import { useRectSelect } from './ui/rectSelect';
import { layoutOf, leavePresent, showView, SplitView, ViewSwitch } from './ui/splitView';
import { usePlayWhenReady } from './ui/usePlayWhenReady';
import { useStartOfSong } from './ui/otherSong';
import { useOpenedAddress } from './ui/openedAddress';
import { StartDialog } from './ui/startDialog';
import { WelcomeDialog } from './ui/welcomeDialog';
import { LoopButton, PlayButtons, SongTempo, useSpacePlays } from './ui/transportBar';
import { MetronomeButton } from './ui/metronomeButton';
import { RecordButton } from './ui/recordButton';
import { RecordFlash } from './ui/recordFlash';
import { useCapture } from './ui/useCapture';
import { SettingsButton } from './ui/settingsButton';
import { SongPlace } from './ui/songPlace';
import { Toolbar } from './ui/toolbar';
import { InstrumentArrows } from './ui/tracks/instrumentArrows';
import { useInstrumentSteps } from './ui/useInstrumentSteps';
import { StatusBar } from './ui/statusBar';
import { TrackList, type GivenTrackActions } from './ui/tracks/trackList';
import { PianoRoll } from './ui/roll/pianoRoll';
import { RecordingEditor } from './ui/recording/recordingEditor';
import { noteRoute, notesCanRun } from './core/songPlayback';
import { stillOpen, type Opened } from './core/recordingPieces';
import { ArmedInput } from './ui/armedInput';
import { MidiKeysInput } from './ui/midiKeysInput';
import { useMidiSound } from './ui/midiSound';
import { useSilentWarning } from './ui/silentWarning';
import { PadInput } from './ui/padInput';
import { withDrumPlaying, withKit } from './core/kitSounds';
import { DrumLayoutContext } from './ui/usePads';
import { LaunchPads } from './ui/launch/launchPads';
import { useClipHome } from './ui/launch/slotEdits';
import { slotPlace } from './core/launchGrid';
import { ControllerInput } from './ui/controller/controllerInput';
import { ControllerView } from './ui/controller/controllerView';
import { ControllerGuide } from './ui/controller/controllerGuide';
import { DeviceOffer } from './ui/controller/deviceOffer';
import { quickStartSong } from './ui/controller/quickStart';
import { usePlayedDevice } from './ui/midi';
import { KnobBar } from './ui/controller/knobBar';
import { useMidiClock } from './ui/useMidiClock';
import { chooseKnob } from './core/controllerKnobs';
import { MixerButton } from './ui/mixerButton';
import type { RackTemplate } from './core/rackTemplates';
import { withRack } from './ui/templates/templateMenu';
import { TemplateDialog } from './ui/templates/templateDialog';
import { defaultTemplate } from './ui/templates/templateStore';
import { PresentButton } from './ui/present/presentButton';
import { PresentView } from './ui/present/presentView';
import { fullScreen } from './ui/present/useFullScreen';
import { stripOrder } from './ui/stripDrag';
import { useRecording } from './ui/useRecording';
import { useKnobTurns } from './ui/useKnobTurns';
import { useLines } from './ui/useLines';
import { BackToLine } from './ui/backToLine';
import { placedClips } from './core/timeline';
import { Cables, cableTitle, jackTitle, type Drag } from './ui/cables';
import { JACK_TAPS, jackAt, jackNear, TOUCH_OWN, type Pt } from './ui/jackFinder';
import { addsToSelection, SelectButton, useTouchThere } from './ui/selectMore';
import { useSongFeeds } from './ui/songFeed';
import { DOUBLE_TAP, DOUBLE_TAP_REACH, LONG_PRESS, LONG_PRESS_SLOP } from './ui/gestures';

/** Where in the palette new cables start: a different colour each visit. */
const FIRST_COLOR = Math.floor(Math.random() * 1000);
/** The rack of an empty instrument. */

/** The whole app: toolbar, tracks, rack with cables, and dialogs. greet: start with the Welcome dialog; onGreeted: it was closed. */
export default function App({ engine, initial, undoSteps, onChange, greet, onGreeted }: { engine: Engine; initial: Song; undoSteps: UndoStack<Song>; onChange(s: Song): void; greet: boolean; onGreeted(): void }) {
  // The rack shows one track's instrument, the root; edits to it go into the song (see useSong)
  const { song, history, track, trackRef, show: showTrack, root, setRoot, changeRoot } = useSong(initial, undoSteps);
  const { set: setSong, begin, change: changeSong, record: recordDeed, discard } = history;
  // The rack shows the rack itself or the inside of a sub-patch; edits go through the view (see useSubView)
  const view = useSubView({ root, setRoot, changeRoot });
  const { here, hereRef, patch, setPatch, change } = view;
  /** The id the audio engine knows a module of the shown patch by: its track's, then the sub-patches' around it. */
  const inEngine = useCallback((mid: string) => engineId(trackRef.current.id, hereRef.current.prefix + mid), [trackRef, hereRef]);
  const rootRef = useLatest(root);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useLatest(drag);
  /** The cable drag's touch handlers while one is under way: touch events keep it going if Safari cancels the pointer. */
  /** Locks scrolling for a touch that starts a drag on the given element (set by the touch-lock effect). */
  const touchThere = useTouchThere();
  const touchLock = useRef<((el: Element) => void) | null>(null);
  const touchDrag = useRef<{ move(x: number, y: number): void; end(x: number, y: number, cancelled: boolean): void } | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  /** Modules being dragged: the rack order they would land in (shown live), and where each one floats. */
  const [modDrag, setModDrag] = useState<{ order: string[]; lifts: Record<string, Lift> } | null>(null);
  /** Selected modules, for copy, duplicate and remove. May hold ids of modules that are gone: use sel(). */
  const [selected, setSelected] = useState<string[]>([]);
  const selectedRef = useLatest(selected);
  const getSelected = useCallback(() => selectedRef.current, [selectedRef]);
  /** Where a press on a module name started, to tell a click (select) from a drag (move), and the touch long-press timer. */
  const modPress = useRef<{ mid: string; x: number; y: number; add: boolean; timer: number } | null>(null);
  /** The open module menu: where, and for which module. */
  const [modMenu, setModMenu] = useState<{ x: number; y: number; mid: string } | null>(null);
  const closeModMenu = useCallback(() => setModMenu(null), []);
  /** The knob waiting to learn a MIDI controller. */
  const [learn, setLearn] = useState<Learn | null>(null);
  /** What the knobs of a known MIDI controller are doing. */
  const [controllerView] = useState(() => new ControllerView());
  useMidiClock(engine);
  const learnRef = useLatest(learn);
  /** The open cable menu: where, and for which cable. */
  const [cableMenu, setCableMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const closeCableMenu = useCallback(() => setCableMenu(null), []);
  /** The open menu of an empty input: where, and for which. */
  const [inputMenu, setInputMenu] = useState<{ x: number; y: number; to: End } | null>(null);
  const closeInputMenu = useCallback(() => setInputMenu(null), []);
  const [msg, setMsg] = useState('');
  const audioOn = useSyncExternalStore(engine.subscribe, engine.isRunning);
  const audioOff = !audioOn && engine.isOff();
  const [libOpen, setLibOpen] = useState(false);
  /** The Share link or Export audio dialog of the instrument or the song, or Song properties, when open. */
  const [dialog, setDialog] = useState<'samples' | 'sample' | 'share' | 'export' | 'song' | 'shareSong' | 'exportSong' | 'modifySong' | 'saveMidi' | 'templates' | 'saveTemplate' | null>(null);
  const closeDialog = useCallback(() => setDialog(null), []);
  /** The sample the samples window begins with, if it was opened from one. */
  const [sampleAt, setSampleAt] = useState<string | undefined>();
  const openSamples = useCallback((id?: string) => { setSampleAt(id); setDialog('samples'); }, []);
  const showSample = useCallback((id: string) => { setSampleAt(id); setDialog('sample'); }, []);
  /** What the Analyse window shows, or null, and the dialog it was opened from, which comes back when it closes. */
  const [analysis, setAnalysis] = useState<{ subject: AnalyseSubject; back: typeof dialog } | null>(null);
  const analyse = useCallback((subject: AnalyseSubject, back: typeof dialog = null) => { setAnalysis({ subject, back }); setDialog(null); }, []);
  /** The recording to be made tracks of, in the song that holds it, or null. */
  const [rebuilding, setRebuilding] = useState<RebuildSubject | null>(null), endRebuilding = useCallback(() => setRebuilding(null), [setRebuilding]);
  /** The track whose instrument is matched to a recording, or null. */
  const [matching, setMatching] = useState<string | null>(null), endMatching = useCallback(() => setMatching(null), [setMatching]);
  const closeAnalysis = useCallback(() => { setDialog(analysis?.back ?? null); setAnalysis(null); }, [analysis]);
  /** The module whose Presets dialog is open, by id, or null. */
  const [presetFor, setPresetFor] = useState<string | null>(null);
  const closePresets = useCallback(() => setPresetFor(null), []);
  /** The sub-patch whose Edit dialog is open; isNew when it was just made. */
  /** at: the path to the patch holding it, which need not be the one shown (Edit from inside the sub-patch). */
  const [subEdit, setSubEdit] = useState<{ id: string; isNew: boolean; at: SubPath } | null>(null);
  /** The instrument's name, kept in the rack so Undo covers it; Untitled when it has none. */
  const name = instrumentName(root);
  /** The modules of the level shown as they were in the original instrument, for the marks on the knobs. */
  const originals = useOriginals();
  const wasModules = useMemo(() => {
    const from = originals.of(song, track);
    return from && counterpartsAt(root, from.patch, here);
  }, [originals, song, track, root, here]);
  /** What the modules of the level shown get from the track and the song without a cable. */
  const feeds = useSongFeeds(song, track, here);
  /** Properties open of instruments and songs that are not in this song, from their tooltips; the last is on top. */
  const [stored, setStored] = useState<readonly Stored[]>([]);
  const showModules = useCallback((found: FoundModules) => setStored(s => [...s, { kind: 'modules', found }]), []);
  /**
   * Changes the instrument's name or description from the Instrument properties dialog. fresh starts a
   * new undo step (the first change after a field gets focus), so a burst of typing undoes in one step.
   */
  const editInfo = useCallback((info: InstrumentInfo, fresh: boolean) => {
    if (fresh) begin('Changed the instrument’s details');
    setRoot(p => withInfo(p, info));
  }, [begin, setRoot]);
  const closeLib = useCallback(() => setLibOpen(false), []);
  const settings = useSettings();
  const played = usePlayedDevice();
  /** The MIDI device whose controls are explained beside the rack, if any. */
  const guided = settings.controllerGuide ? played : undefined;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(greet);
  const onGreetedRef = useLatest(onGreeted);
  const welcomeOpenRef = useLatest(welcomeOpen);
  /** Closes the Welcome dialog for good. Where it was not open, as after a song given in the address, it is still to come. */
  const closeWelcome = useCallback(() => { if (!welcomeOpenRef.current) return; setWelcomeOpen(false); onGreetedRef.current(); }, [welcomeOpenRef, onGreetedRef]);
  const [subLibsOpen, setSubLibsOpen] = useState(false);
  const closeSubLibs = useCallback(() => setSubLibsOpen(false), []);
  const openSettings = useCallback(() => setSettingsOpen(true), []);
  useThemeEverywhere(changeSong);
  const recolor = (what: Colored, palette: readonly string[]) => changeSong(s => withPalette(s, what, palette, true), `Gave all ${what} the colours in Settings`);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  useSpacePlays(engine);
  const help = useOpenHelp();
  const { scroller, box, rack, zoom, zoomTo } = useRackZoom();
  const patchRef = useLatest(patch);
  /** The sub-patches in the rack, whose jacks lead to modules inside. */
  const subIds = useMemo(() => new Set(patch.modules.filter(m => m.sub).map(m => m.id)), [patch]);
  const [jacks] = useState(() => new Map<string, HTMLElement>());
  const [shownSignal] = useState(() => new Map<string, number>());
  // Light every jack, and the plugs in it, by the signal at it. Readings fall back slowly so short peaks stay visible.
  useRaf(() => {
    for (const [key, el] of jacks) {
      const dirAt = key.lastIndexOf(':'), portAt = key.lastIndexOf(':', dirAt - 1);
      const m = key.slice(0, portAt), p = key.slice(portAt + 1, dirAt), out = key.slice(dirAt + 1) === 'o';
      // A sub-patch's jack lights by the inner jack behind it; inside a sub-patch, ids get its prefix
      const fe = subIds.has(m) ? flatJack(patchRef.current, m, p, out) : { m, p };
      const now = fe ? engine.signal(inEngine(fe.m), fe.p, out) : 0;
      const prev = shownSignal.get(key) ?? 0, v = Math.floor(Math.max(now, prev * 0.85) * 50) / 50; // floor, so a fading light reaches 0
      if (v === prev) continue;
      shownSignal.set(key, v);
      el.style.setProperty('--sig', String(v));
    }
    for (const el of rack.current?.querySelectorAll<SVGGElement>('.plug[data-sig]') ?? []) {
      const v = String(shownSignal.get(el.dataset.sig!) ?? 0);
      if (el.style.getPropertyValue('--sig') !== v) el.style.setProperty('--sig', v);
    }
  });
  const color = useRef(FIRST_COLOR);
  /** The colour for a new cable: the palette's colours in turn. */
  const nextColor = () => { const pal = getSettings().cablePalette; return pal[color.current++ % pal.length]; };
  const flashTimer = useRef(0);
  const longPress = useRef(0);
  /** The last touch on a jack or cable, to spot a double tap: what was touched, when and where. */
  const lastTap = useRef({ key: '', t: 0, x: 0, y: 0 });

  const playWhenReady = usePlayWhenReady(engine, song);

  // When another track comes on show, however that happens, leave behind what belonged to the last one's rack
  const [rackOf, setRackOf] = useState(track.id);
  useKeptScroll(scroller, 'rack', `${track.id}/${here.prefix}`);
  if (rackOf !== track.id) {
    setRackOf(track.id);
    view.go(SubPath.ROOT);
    setSelected([]);
    setModDrag(null);
    setMoving(null);
    setModMenu(null);
    setCableMenu(null);
    setInputMenu(null);
    setLearn(null);
    setPresetFor(null);
    setSubEdit(null);
  }
  // Touch: a finger that lands on a jack (even under a cable end), knob, module header, keyboard or
  // audio editor drags it instead of scrolling the page. While such a drag lasts, scrolling is locked:
  // the rack gets the touch-lock class (overflow hidden), and touchmove is cancelled both on the window
  // and on the touched element itself, because picking up a cable removes the element under the finger
  // and its touch events then no longer reach the window. The lock ends when the finger lifts.
  useEffect(() => {
    const root = document.documentElement;
    let target: Element | null = null;
    // Each touch event can arrive twice (on the touched element and on the window): handle it once
    const seen = new WeakSet<TouchEvent>();
    const move = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
      if (seen.has(e)) return;
      seen.add(e);
      const t = e.touches[0];
      if (t) touchDrag.current?.move(t.clientX, t.clientY);
    };
    const unlock = () => {
      if (!root.classList.contains('touch-lock')) return;
      root.classList.remove('touch-lock');
      removeEventListener('touchmove', move, true);
      target?.removeEventListener('touchmove', move as EventListener);
      target?.removeEventListener('touchend', end as EventListener);
      target?.removeEventListener('touchcancel', end as EventListener);
      target = null;
    };
    const end = (e: TouchEvent) => {
      if (e.touches.length || seen.has(e)) return;
      seen.add(e);
      const t = e.changedTouches[0];
      if (t) touchDrag.current?.end(t.clientX, t.clientY, e.type === 'touchcancel');
      unlock();
    };
    const lock = (el: Element) => {
      if (target === el && root.classList.contains('touch-lock')) return;
      unlock();
      root.classList.add('touch-lock');
      target = el;
      addEventListener('touchmove', move, { passive: false, capture: true });
      el.addEventListener('touchmove', move as EventListener, { passive: false });
      el.addEventListener('touchend', end as EventListener);
      el.addEventListener('touchcancel', end as EventListener);
    };
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1) { unlock(); return; } // two fingers still scroll and zoom
      const t = e.touches[0], el = e.target as Element | null;
      if (!el || el.closest?.('button,input,select,textarea,a,.overlay,.help,.trk-pane,.split-bar,.pal')) return;
      if (el.closest?.('.jk,.knob,.mod-head,.kb,.wave') || jackNear(t.clientX, t.clientY)) {
        e.preventDefault();
        lock(el);
      }
    };
    touchLock.current = lock;
    const opts = { passive: false, capture: true };
    addEventListener('touchstart', start, opts);
    addEventListener('touchend', end, true);
    addEventListener('touchcancel', end, true);
    // Lifting the finger also sends pointerup, which releases the lock as a fallback. Not pointercancel:
    // Safari may send that in the middle of a drag, and the drag goes on with touch events.
    addEventListener('pointerup', unlock, true);
    return () => {
      unlock();
      touchLock.current = null;
      removeEventListener('touchstart', start, opts);
      removeEventListener('touchend', end, true);
      removeEventListener('touchcancel', end, true);
      removeEventListener('pointerup', unlock, true);
    };
  }, [touchDrag]);
  useEffect(() => {
    // Every touch, click or key: audio may start only from one (iPad counts the end of a touch)
    // Restarts only from the events that let a page start sound on an iPad: the end of a tap, a click, a key
    const starts = new Set(['touchend', 'click', 'keydown']);
    const wake = (e: Event) => engine.gesture(starts.has(e.type));
    const kinds = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;
    kinds.forEach(k => addEventListener(k, wake, true));
    return () => kinds.forEach(k => removeEventListener(k, wake, true));
  }, [engine]);

  const flash = useCallback((t: string) => {
    setMsg(t);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setMsg(''), 4000);
  }, []);
  const { undo, redo, jump } = useToldUndo(history, flash);
  useEffect(() => { loadTiming.hold(history.transacting); return () => loadTiming.hold(false); }, [history.transacting]);
  useMidiSound(engine, flash);
  useSilentWarning(engine, song, flash);

  // Samples deleted, brought back or loaded: what plays them asks for them again
  useEffect(() => onSampleSounds(ids => engine.samplesChanged(ids)), [engine]);

  // Something saved was deleted, wherever: a step of the song's own Undo (see ui/deletions.ts)
  useEffect(() => onDeletion(d => {
    recordDeed({
      undo: () => {
        const back = d.undo();
        flash(back ? `Brought back “${d.name}”.` : `This browser has no room to bring back “${d.name}”. Delete something else, then press Undo again.`);
        return back;
      },
      redo: () => { flash(`Deleted “${d.name}” again.`); return d.redo(); },
    }, `Deleted “${d.name}” from this browser`);
    flash(`Deleted “${d.name}” from this browser. Undo brings it back.`);
  }), [recordDeed, flash]);

  const recording = useRecording({ engine, song, track, edits: history, show: showTrack, flash });
  const capture = useCapture({ engine, song, track, edits: history, show: showTrack, flash });

  // The clip whose notes cover the instrument, unless it is gone, as after an undo
  const [opened, setOpened] = useState<Opened | null>(() => { const [clip, track, at] = keptText('notes')?.split('\n') ?? []; return clip ? { clip, ...(track ? { track } : {}), ...(at ? { at: +at } : {}) } : null; });
  useLeft('notes', opened && [opened.clip, ...(opened.track ? [opened.track] : []), ...(opened.at === undefined ? [] : [String(opened.at)])].join('\n'));
  // The clips selected, on the timeline and in the recording editor alike
  const picks = useState<readonly string[]>(() => (opened ? [opened.clip] : [])), [, pickClips] = picks;
  const openClip = useMemo(() => opened && stillOpen(song, opened), [song, opened]);
  // A clip of the grid is edited in a song of its own
  const home = useClipHome(song, history, openClip);
  const large = openClip && settings.view !== 'instrument' ? placedClips(home.song, [openClip])[0]?.clip : undefined, roll = large?.id ?? null, notesOpen = !!large && !isAudioClip(large);
  const closeRoll = useCallback(() => setOpened(null), []);
  /** Shows the view chosen. Only the tracks means without a clip open under them. */
  const pickView = (v: View) => { if (v === 'tracks') closeRoll(); showView(v); };

  // The engine plays every track, with bypassed modules taken out (see songEnginePatch), and frozen ones as recordings. One that is armed or has
  // its notes open is played by hand, for which its instrument is needed
  // Launched clips are not in their recordings either, and an instrument takes longer to build than a press may wait
  const { launcher } = engine.transport, launched = useSyncExternalStore(launcher.subscribe, () => launcher.active), launching = !!song.scenes && (settings.launch || launched);
  const frozen = useFrozenTracks(engine, song, [recording.armed, roll ? track.id : null, ...(launching ? song.tracks.map(t => t.id) : [])]);
  const loads = useTrackLoads(song, engine.ctx.sampleRate, track.id, settings.showCpu);
  useEffect(() => { launcher.startOn(settings.launchWhen); }, [launcher, settings.launchWhen]);
  const { heard } = recording;
  useEffect(() => { engine.syncSong(heard, frozen.playing); }, [engine, heard, frozen.playing]);
  useEffect(() => { onChange(song); }, [song, onChange]);
  /** Freezes a track, so that it plays as a recording of itself, or lets it thaw. */
  const freeze = (id: string, on: boolean) => {
    const t = song.tracks.find(x => x.id === id)!, why = on ? whyNotFreeze(t) : null;
    if (why) { flash(why); return; }
    changeSong(s => freezeTrack(s, id, on), `${on ? 'Froze' : 'Unfroze'} “${trackName(t)}”`);
    flash(on ? `Froze “${trackName(t)}”. Once recorded, it plays as a recording of itself, and its instrument rests.` : `Unfroze “${trackName(t)}”: its instrument plays again.`);
  };
  /** Opens a clip, its notes in the piano roll or its recording in the editor of those, and its track. Returns whether it is there. */
  const openLarge = (id: string): boolean => {
    const onTimeline = placedClips(song, [id])[0], placed = onTimeline ?? slotPlace(song, id);
    if (!placed) return false;
    setOpened({ clip: id, ...(onTimeline ? { track: onTimeline.trackId, ...(isAudioClip(onTimeline.clip) ? {} : { at: onTimeline.clip.start }) } : {}) });
    if (!onTimeline) pickClips([id]); // the timeline has selected its own already
    showTrack(placed.trackId);
    return true;
  };
  /** Shows a clip large under the tracks, also while they show alone (layoutOf). */
  const editNotes = (id: string) => { openLarge(id); };

  // Say so when the audio output was restarted because the sound was lagging (see audio/outputDelay.ts)
  // (A restart because the page came back happens quietly: nothing was heard late yet.)
  useEffect(() => engine.outputDelay?.onLag(delay => {
    flash(`The sound has fallen ${Math.round(delay * 1000)} ms behind. If it stays behind, press Restart audio now in Settings.`);
  }), [engine, flash]);

  /** Module libraries were installed or removed: check every track's module types again (not undoable), and say msg. */
  const libraryChanged = useCallback((msg: string) => {
    setSong(s => updateInstruments(s, recheckTypes));
    flash(msg);
  }, [setSong, flash]);

  /** Adds a track with an instrument, or with the rack of a template when it has no name, and shows it. after: the track it goes below, if not last. */
  const newTrack = (p: Patch, name: string, info?: ExampleInfo, after?: string) => {
    const given = withStartLayout(name ? asChosen(p, name, info) : p, getSettings().newDrums), palette = getSettings().trackPalette;
    const next = after ? addTrackAfter(song, given, after, palette) : addTrack(song, given, palette), made = addedTrack(song, next)!;
    changeSong(() => next, name ? `Added a track with “${name}”` : 'Added a track');
    showTrack(made.id);
    if (name && isEffectTrack(made)) {
      flash(`Added the effect track “${name}”. Turn up → ${name} on the tracks that should go through it.`);
      return;
    }
    if (name) { flash(`Added a track with “${name}”.`); return; }
    if (settings.view === 'tracks') showView('split'); // an empty rack needs somewhere to build
    flash(p.modules.length ? 'Added a track with a new instrument, begun from a template.' : 'Added a track with an empty instrument. Choose another for it in the Instrument menu, or add modules.');
  };
  const newTrackRef = useLatest(newTrack);
  /** The same, for the palette, which is drawn again only when what it is given changes. */
  const onAddTrack = useCallback<LoadInstrument>((...args) => newTrackRef.current(...args), [newTrackRef]);
  /** Adds a copy of a track after it, and shows it. */
  const twinTrack = (id: string) => {
    const next = duplicateTrack(song, id), t = song.tracks.find(x => x.id === id)!, what = t.isGroup ? 'group' : 'track';
    changeSong(() => next, `Duplicated the ${what} “${trackName(t)}”`);
    showTrack(addedTrack(song, next)!.id);
    flash(`Duplicated the ${what}, with its ${t.isGroup ? 'effects and tracks' : 'instrument and clips'}.`);
  };
  /** Adds a TRACK IN at the start of a track's rack, and shows it to be patched. */
  const addTrackIn = (id: string) => {
    const m = makeModule('trackin');
    changeSong(s => updateInstrument(s, id, p => ({ ...p, modules: [m, ...p.modules] })), 'Added TRACK IN');
    showTrack(id);
    if (settings.view === 'tracks') showView('split');
    flash('Added TRACK IN. Patch its V/Oct and Gate, as from a keyboard, and it plays this track’s notes.');
  };
  /** Patches something the track puts out into an input, through TRACK IN. title: the input's name. */
  const patchTrack = (jack: string, to: End, title: string) => {
    const { patch: next, added, tookNotes } = patchFromTrack(patchRef.current, jack, to, { id: uid('c'), color: nextColor() });
    change(() => next, `Patched the track into ${title}`);
    if (added) reveal([added]);
    flash([added ? `Added TRACK IN and patched it into ${title}.` : `Patched TRACK IN into ${title}.`, ...(tookNotes ? ['The track’s notes now come only through TRACK IN.'] : [])].join(' '));
  };
  /** Copies a track to the clipboard. Returns what else the user is to know. */
  const trackToClipboard = (id: string) => {
    const copied = copyTrack(song, id);
    return copied ? appClipboard.write(copied, song) : '';
  };
  /** Adds a copied track, or one with a copied instrument, after a track, and shows it. */
  const pasteAfter = (id: string, copied: ThingOf<'track' | 'instrument'>) => {
    if (copied.kind === 'instrument') { newTrack(copied.patch, copied.name, undefined, id); return; }
    const next = pasteTrack(song, copied.track, id, copied.members), what = `${copied.track.isGroup ? 'group' : 'track'} “${trackName(copied.track)}”`;
    changeSong(() => next, `Pasted the ${what}`);
    showTrack(addedTrack(song, next)!.id);
    flash(`Pasted the ${what}.`);
  };
  /** Makes a group with a track in it, and shows it, for its effects. */
  const groupTrack = (id: string) => {
    const next = makeGroup(song, id, getSettings().trackPalette), made = addedTrack(song, next);
    if (!made) return;
    changeSong(() => next, `Made a group with “${trackName(song.tracks.find(t => t.id === id)!)}”`);
    showTrack(made.id);
    flash('Made a group. Drag more tracks into it, or choose “Put into” in their ⋯ menus. Effects between its RETURN and AUDIO work on all of them.');
  };
  /** Deletes a track, or a group with its tracks; if it was on show, the one after it, or else before it, comes on show. The last one gives way to an empty track. */
  const dropTrack = (id: string, done = 'Deleted') => {
    const i = song.tracks.findIndex(t => t.id === id), next = removeTrack(song, id, getSettings().trackPalette);
    if (next === song) return;
    const inside = membersOf(song, id).length, what = `${song.tracks[i].isGroup ? 'group' : 'track'} “${trackName(song.tracks[i])}”`;
    changeSong(() => next, `${done} the ${what}`);
    if (!next.tracks.some(t => t.id === track.id)) showTrack(next.tracks[Math.min(i, next.tracks.length - 1)].id);
    flash(`${done} the ${what}${inside ? ` and the ${inside === 1 ? 'track' : `${inside} tracks`} in it` : ''}.${song.tracks.length === inside + 1 ? ' An empty track took its place.' : ''} Undo brings it back.`);
  };
  /** What puts a track's instrument back to its original, as one undoable step, or undefined if it has none. */
  const reloading = (id: string) => {
    const t = song.tracks.find(x => x.id === id), from = t && originals.of(song, t);
    return from && (() => {
      const n = instrumentName(t.instrument);
      changeSong(s => updateInstrument(s, id, p => backToOriginal(p, from)), `Reloaded the instrument “${n}”`);
      if (id === track.id) view.go(SubPath.ROOT);
      flash(`Reloaded “${n}”. Undo brings back your changes.`);
    });
  };
  const matched = matching !== null && song.tracks.find(t => t.id === matching);
  /** Gives a track the instrument found for a recording: its own with other knobs, or another one. */
  const takeMatched = (id: string, n: string, p: Patch, own: boolean) => {
    changeSong(s => (own ? updateInstrument(s, id, () => p) : swapInstrument(s, id, asChosen(freshIds(p), n, presetNamed(n)), getSettings().newDrums)), `Matched “${n}” to a recording`);
    if (!own && id === track.id) view.go(SubPath.ROOT);
    flash(`“${n}” is set to sound like the recording. The orange marks on its knobs show where they were.`);
  };
  const playable = useMemo(() => notesCanRun(root) || noteRoute(root).names.length > 0, [root]), keysPlayIt = playable && settings.view !== 'tracks' && !settings.present;
  const stepInstrument = useInstrumentSteps({ history, shownId: track.id, onSwapped: id => { if (id === track.id) view.go(SubPath.ROOT); }, flash });
  /**
   * Saves a track's instrument under its name in one step. An untitled one, or a built-in one (which must
   * be renamed before it is saved), opens Instrument properties to name it.
   */
  const saveInstrument = useCallback(({ id, instrument: p }: Track) => {
    const n = instrumentName(p), wait = instrumentWaits(p);
    if (wait !== undefined) { showTrack(id); setLibOpen(true); if (wait) flash(wait); return; }
    flash(instrumentStore.save(n, p) ? `Saved “${n}” in this browser.` : 'This browser would not let the page store data. Use Export file instead.');
  }, [flash, showTrack]);
  const quickSave = useCallback(() => saveInstrument(trackRef.current), [saveInstrument, trackRef]);

  const trackActions: GivenTrackActions = {
    reloading, onStep: stepInstrument, onMatch: setMatching,
    onArm: recording.arm,
    // Choosing a track is asking for its instrument
    onShow: id => { showTrack(id); closeRoll(); },
    onLoad: (t, ...given) => loadInto(t, ...given),
    onNew: (t, from) => { beginNew(t, from); trackActions.onInstrument(t.id); }, onTemplates: () => setDialog('templates'),
    // The dialog is about the track on show, so another is shown first
    onProperties: id => { if (id !== track.id) trackActions.onShow(id); setLibOpen(true); }, onSave: t => saveInstrument(t),
    onInstrument: id => { showTrack(id); closeRoll(); if (settings.view === 'tracks') showView('split'); },
    onDuplicate: twinTrack, onTrackIn: addTrackIn, onRemove: id => dropTrack(id), onPasted: pasteAfter, onGroup: groupTrack,
    onCopy: id => { const more = trackToClipboard(id); flash(`Copied the track, with its instrument and clips. Paste adds it below the track shown.${more}`); },
    onCut: id => { trackToClipboard(id); dropTrack(id, 'Cut'); }, onAnalyse: id => analyse({ track: id }), onFreeze: freeze, onCopyInstrument: t => flash(copyInstrument(t.instrument)) };

  /**
   * Replaces the whole rack, with its name and other details, in one undoable step. info: for
   * an example instrument, whose details are kept beside it; otherwise the rack's
   * own. Fresh ids keep the audio engine from reusing old modules. did: the undo step; said: the message, where these are not about loading.
   */
  const loadInto = useCallback(({ id, instrument }: Track, p: Patch, n: string, info?: ExampleInfo, did = `Loaded the instrument “${n}”`, said = `Loaded “${n}”.`) => {
    changeSong(s => swapInstrument(s, id, asChosen(freshIds(p), n, info), getSettings().newDrums), did);
    if (id === trackRef.current.id) view.go(SubPath.ROOT);
    flash(`${said}${hasLines(instrument) ? ' The lines that moved the knobs of the last instrument went with it. Undo brings them back.' : ''}`);
  }, [changeSong, trackRef, flash, view]);
  /** Begins a new instrument on a track with a copy of a template's rack, and shows it. */
  const beginNew = (t: Track, from: RackTemplate) => {
    loadInto(t, from.patch, UNTITLED, undefined, 'Began a new instrument', `Began a new instrument with ${withRack(from)}. Undo brings back the one you had.`);
  };
  /** The same as loadInto, for the track shown. */
  const load = useCallback<LoadInstrument>((...given) => loadInto(trackRef.current, ...given), [loadInto, trackRef]);

  const startOf = useStartOfSong(engine.transport, song);
  /** Opens a song in place of the one worked on, from its start, as one undoable step. Returns it as it was opened, with ids of its own. */
  const loadSong = useCallback((s: Song, label = `Opened the song “${songName(s)}”`) => {
    const opened = { ...freshSong(s), example: s.example ?? false };
    startOf(opened);
    engine.played.clear(); // played on the tracks of the last song
    changeSong(() => opened, label);
    return opened;
  }, [engine, changeSong, startOf]);
  const midi = useMidiImport(flash, useCallback(() => { closeDialog(); closeWelcome(); }, [closeDialog, closeWelcome]));
  // The assistant reads the app as it is at each question; it shows, and asks Claude, only while there is a key
  const aiOn = useAssistantWay() !== null;
  const assistant = useAssistant({
    song, trackId: track.id, root, here, selected, roll, armed: recording.armed ?? null, history, engine, msg,
    audio: audioOn ? 'on' : audioOff ? 'paused' : 'waiting',
    dialog: openDialogTitle({ stored: stored.at(-1)?.kind, settings: settingsOpen, welcome: welcomeOpen, instrument: libOpen, libraries: subLibsOpen, help: help?.module ? getDef(help.module).name : null, guide: help?.view ? guideOf(help.view).title : null,
      presets: !!presetFor, subPatch: !!subEdit, midiFile: midi.opened?.kind, other: analysis ? 'analyse' : dialog }),
  }, {
    // What the assistant may do to the UI: what the user's own clicks do (called while it answers, after this render)
    engine, showTrack, zoomTo, select: setSelected, reveal: id => reveal([id]),
    goTo: path => { view.go(path); setSelected([]); },
    openRoll: id => { if (id) { pickClips([id]); openLarge(id); } else closeRoll(); },
    changeSong: (fn, label) => history.change(fn, label),
    openTransaction: history.openTransaction, commit: history.commit, record: recordDeed, loadSong, recording: () => recording,
    openDialog: (d, module) => {
      if (d === null) { setSettingsOpen(false); setLibOpen(false); setSubLibsOpen(false); openHelp.close(); setDialog(null); setAnalysis(null); setPresetFor(null); setSubEdit(null); setStored([]); if (welcomeOpen) closeWelcome(); }
      else if (d === 'settings') setSettingsOpen(true);
      else if (d === 'instrument') setLibOpen(true);
      else if (d === 'libraries') setSubLibsOpen(true);
      else if (d === 'welcome') setWelcomeOpen(true);
      else if (d === 'help') { if (module) openHelp.open({ module }); }
      else if (d === 'samples') openSamples();
      else setDialog(d);
    },
  });
  const songActions: Omit<SongActions, 'onPaste'> = {
    onManage: () => setDialog('song'), onSave: () => saveSong(),
    ...(aiOn ? { onModify: () => setDialog('modifySong') } : {}),
    onNew: () => {
      const { patch: rack, name: template } = defaultTemplate(), empty = !rack.modules.length;
      loadSong(songFromPatch(withStartLayout(freshIds(rack), getSettings().newDrums), getSettings().trackPalette));
      if (settings.view === 'tracks') showView('split'); // an empty rack needs somewhere to build
      flash(`Started a new song${empty ? '. Choose an instrument for its track in the Instrument menu, or add modules.' : ` with the rack of the template “${template}”.`} Undo brings back the song you had.`);
    },
    onLoad: s => { loadSong(s); flash(`Opened “${songName(s)}”. Undo brings back the song you had.`); },
    onReload: s => { loadSong(s, `Reloaded the song “${songName(s)}”`); flash(`Reloaded “${songName(s)}”. Undo brings back your changes.`); },
    onCopy: () => flash(copySong(song)),
    onMidi: f => void midi.open(f),
  };
  /** Opens a file that is no sound: a song, an instrument or something copied by what its text says, or else a MIDI or tracker file. */
  const openFile = (f: File) => { if (/\.(json|txt)$/i.test(f.name) || f.type === 'application/json') void appClipboard.open(f); else if (/^(image|video|text)\/|pdf$/.test(f.type)) flash(`${f.name}: this kind of file cannot be opened here.`); else void midi.open(f); };
  /** Opens a song from the Welcome dialog and plays it, presented over the whole screen. */
  // Presented, as a first song is to be heard and seen; its tracks are what closing that shows
  const welcomeSong = (s: Song) => { fullScreen.set(true); /* at once, while the press counts */ songActions.onLoad(s); showView('tracks'); setSettings({ present: true }); soundOn(engine); playWhenReady(); };
  /** After a MIDI or tracker file has been imported: from Welcome, the song shows as its tracks, as an example song does. */
  /** Shows a track in place of the dialog that named it. */
  const showTrackOf = (id: string) => { closeDialog(); if (settings.view === 'instrument') showView('split'); showTrack(id); };
  /** Closes what may lie over the samples and Analyse windows, and over the tracks. */
  const closeProperties = () => { setLibOpen(false); setStored([]); if (welcomeOpen) closeWelcome(); };
  /** The tooltip of an instrument or a song was clicked: its properties. */
  const openTip = (what: TipOpens) => {
    const x = openedBy(what, song, track.id);
    if (!x) flash('That is no longer there.');
    else if (x.kind === 'now') setDialog('song');
    else if (x.kind === 'track') { closeDialog(); trackActions.onProperties(x.id); }
    else setStored(s => [...s, x]);
  };
  /** Asks how to make tracks of a recording of the song, or of a stored sample, which gets a track of its own then. */
  const rebuildClip = (clipId: string) => setRebuilding({ song, clipId, label: 'Rebuilt a recording as tracks' });
  const rebuildSample = async (id: string) => {
    const take = await sampleTake(engine.ctx, id, flash);
    if (!take) return;
    closeDialog();
    setRebuilding({ ...withSampleTrack(song, take, sampleName(id) ?? 'Recording', getSettings().trackPalette), label: 'Rebuilt a sample as tracks' });
  };
  /** Shows the tracks made of it, and has the assistant go on with them if asked. */
  const showRebuilt = (made: Song, group: string, said: string, how?: Improvement) => {
    changeSong(() => made, rebuilding!.label);
    if (settings.view === 'instrument') showView('split');
    showTrack(group);
    flash(said);
    if (how) assistant.improve(made, how);
  };
  const midiImported = () => { if (midi.opened?.toTracks) showView('tracks'); midi.close(); };
  /** Opens a song made of a MIDI or tracker file, and has the assistant modify it if asked. warning: what to tell of its samples. */
  const openImported = (s: Song, warning = '', how?: Improvement) => {
    const opened = loadSong(s);
    midiImported();
    if (how) assistant.improve(opened, how);
    flash(`Opened “${songName(s)}”.${how?.savedAs ? ` The original is saved as “${how.savedAs}”.` : ''}${warning && ` ${warning}`} Undo brings back the song you had.`);
  };
  /** Adds the tracks of such a file to the song. warning: what else to say. */
  const addImported = (add: (s: Song) => Song, n: number, warning = '') => {
    const what = `Added ${n === 1 ? 'a track' : `${n} tracks`} from “${midi.opened!.name}”`;
    changeSong(add, what);
    midiImported();
    flash(`${what}. Undo takes ${n === 1 ? 'it' : 'them'} away.${warning && ` ${warning}`}`);
  };
  /** Opens an instrument from there, alone in a new song. */
  const welcomeInstrument = ({ patch: p, name: n, ...info }: Preset) => {
    loadSong(songFromPatch(withStartLayout(asChosen(freshIds(p), n, info), getSettings().newDrums), getSettings().trackPalette));
    showView('instrument');
    soundOn(engine);
    flash(`Opened “${n}” in a new song. Undo brings back the song you had.`);
  };
  /** Opens a song to play from a MIDI keyboard: its first track armed, and beside it what the controls do. */
  const midiStart = () => {
    const [keys] = loadSong(quickStartSong()).tracks;
    recording.arm(keys.id);
    showView('split');
    setSettings({ controllerGuide: true });
    soundOn(engine);
    flash('Ready to play. The red button records you. Undo brings back the song you had.');
  };
  /** Saves the song under its name, or opens Song properties to name it. */
  const saveSong = useCallback(() => {
    const wait = songWaits(song);
    if (wait !== undefined) { setDialog('song'); if (wait) flash(wait); return; }
    flash(savedSongs.save(songName(song), song) ? `Saved the song “${songName(song)}” in this browser.` : 'This browser would not store the song: its space may be full. Use Export file in Song properties instead.');
  }, [song, flash]);

  const menuAction = (a: MenuAction) => {
    if (a === 'copy') { flash(copyInstrument(root, name)); return; }
    if (a === 'save') { quickSave(); return; }
    if (a === 'manage') setLibOpen(true);
    else if (a === 'match') setMatching(track.id);
    else if (a === 'templates' || a === 'saveTemplate') setDialog(a);
    else change(p => ({ ...p, cables: [] }), 'Removed all cables');
  };

  const [beginning, begun] = useOpenedAddress({ loadSong, load, flash });

  /** Whether this touch on key (a jack or cable) follows a touch on the same one closely enough to be a double tap. */
  const isDoubleTap = useCallback((key: string, e: { clientX: number; clientY: number }) => {
    const last = lastTap.current, now = performance.now();
    const hit = last.key === key && now - last.t < DOUBLE_TAP && Math.hypot(e.clientX - last.x, e.clientY - last.y) < DOUBLE_TAP_REACH;
    lastTap.current = hit ? { key: '', t: 0, x: 0, y: 0 } : { key, t: now, x: e.clientX, y: e.clientY };
    return hit;
  }, []);

  /** Maps a MIDI controller to a knob, taking it away from any other knob it moved. */
  const learned = useCallback((l: Learn, map: { cc: number; ch: number }) => {
    setLearn(null);
    // The controller leaves any knob it played, in the rack or inside any sub-patch
    changeRoot(r => l.at.update(mapLevels(r, q => clearMidiCc(q, map)), q => assignMidi(q, l.m, l.p, map)), `Mapped MIDI CC ${map.cc} to a knob`);
    const m = l.at.in(rootRef.current)?.modules.find(x => x.id === l.m);
    const pd = m && defOf(m).params.find(x => x.id === l.p);
    flash(`MIDI CC ${map.cc} (channel ${map.ch}) now plays ${m ? defOf(m).name : ''} ${pd?.label ?? l.p}.`);
  }, [changeRoot, flash, rootRef]);

  const songRef = useLatest(song);
  const lines = useLines({ engine, songRef, rootRef, trackRef, hereRef, change, changeSong: history.change, flash });
  const { automate, removeLine } = lines;
  const knobs = useKnobTurns({ engine, rootRef, trackRef, begin, setRoot });

  /** Removes one cable (undoable), with a buzz and a note on touch screens. */
  const removeCable = useCallback((id: string) => {
    change(p => ({ ...p, cables: p.cables.filter(c => c.id !== id) }), 'Removed a cable');
    navigator.vibrate?.(15);
    flash('Cable removed. Undo brings it back.');
  }, [change, flash]);

  const toRack = useCallback((x: number, y: number): Pt => {
    const r = rack.current!.getBoundingClientRect(), z = rackScale(rack.current!);
    return { x: (x - r.left) / z, y: (y - r.top) / z };
  }, [rack]);

  /** Adds a cable alongside any already on either jack; returns false if it was refused. record=false when the undo snapshot was already taken. */
  const connect = useCallback((from: End, to: End, c: string, record = true) => {
    const p = patchRef.current;
    const fm = p.modules.find(m => m.id === from.m), tm = p.modules.find(m => m.id === to.m);
    if (!fm || !tm) return false;
    if (p.cables.some(x => x.from.m === from.m && x.from.p === from.p && x.to.m === to.m && x.to.p === to.p)) return false;
    const add = (p: Patch) => ({ ...p, cables: [...p.cables, { id: uid('c'), from, to, color: c }] });
    if (record) change(add, `Connected ${defOf(fm).name} to ${defOf(tm).name}`); else setPatch(add);
    return true;
  }, [change, patchRef, setPatch]);

  /** The selected modules that are still in the rack, in rack order. */
  const sel = useCallback(() => {
    const ids = new Set(selectedRef.current);
    return patchRef.current.modules.filter(m => ids.has(m.id)).map(m => m.id);
  }, [patchRef, selectedRef]);

  /** "KICK" for one module, "3 modules" for more: of modules in the rack (ids), or of the given module states. */
  const what = useCallback((ids: string[] | ModuleState[]) => {
    if (ids.length !== 1) return `${ids.length} modules`;
    const m = typeof ids[0] === 'string' ? patchRef.current.modules.find(x => x.id === ids[0]) : ids[0];
    return m ? defOf(m).name : 'the module';
  }, [patchRef]);

  /** Scrolls the first of the given modules into view once it is drawn. */
  const reveal = useCallback((ids: string[]) => {
    requestAnimationFrame(() => rack.current?.querySelector(`[data-mod="${ids[0]}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }));
  }, [rack]);
  /** Adds a module to the end of the rack and scrolls it into view. */
  const addModule = useCallback((m: ModuleState) => { change(p => withKitStarted(p, { ...p, modules: [...p.modules, m] }, getSettings().newDrums), addedModules([m])); reveal([m.id]); }, [change, reveal]);
  const onAddModule = useCallback((t: ModType) => addModule(makeModule(t)), [addModule]);
  const onAddSub = useCallback((m: ModuleState) => { addModule(m); flash(`Added the sub-patch “${m.sub?.name}”.`); }, [addModule, flash]);
  const openLibraries = useCallback(() => setSubLibsOpen(true), []);
  /** Selects one module and scrolls it into view, as from the load meter's list. */
  const revealOne = useCallback((id: string) => { leavePresent(); if (getSettings().view === 'tracks') showView('split'); view.go(SubPath.ROOT); setSelected([id]); reveal([id]); }, [reveal, view]);

  /** Shows the inside of sub-patch id of the shown patch in the rack. */
  const openSub = useCallback((id: string) => {
    if (!patchRef.current.modules.find(m => m.id === id)?.sub) return;
    view.go(hereRef.current.child(id));
    setSelected([]);
    setModDrag(null);
    scroller.current?.scrollTo({ top: 0, left: 0 });
  }, [patchRef, hereRef, scroller, view]);
  /** Goes out to level n of the path (0 is the rack), selecting the sub-patch just left. */
  const leaveTo = useCallback((n: number) => {
    const p = hereRef.current, left = p.ids[n];
    if (left === undefined) return;
    view.go(p.take(n));
    setSelected([left]);
    requestAnimationFrame(() => rack.current?.querySelector(`[data-mod="${left}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  }, [hereRef, rack, view]);

  const copyMods = useCallback((ids: string[]) => {
    if (!ids.length) return;
    const more = appClipboard.write({ kind: 'modules', clip: makeClip(patchRef.current, ids) });
    flash(`Copied ${what(ids)}. Paste from the menu on a module name (Ctrl+V).${more}`);
  }, [patchRef, flash, what]);

  /** Adds copied modules after module `after` (or at the end), and selects them. */
  const pasteMods = useCallback((after: string | null, withCables: boolean, clip: CopiedModules) => {
    const r = pasteClip(patchRef.current, clip, after, withCables);
    change(() => r.patch, `Pasted ${what(clip.modules)}`);
    setSelected(r.ids);
    reveal(r.ids);
    flash(`Pasted ${what(clip.modules)}${withCables ? ' with cables' : ''}. Undo removes ${r.ids.length === 1 ? 'it' : 'them'}.`);
  }, [patchRef, change, flash, what, reveal]);

  const pasting = usePasting({
    ctx: engine.ctx, flash, song, track, pasteAfter, loadInto, pasteMods, openFile,
    showRack: () => { closeRoll(); leavePresent(); if (getSettings().view === 'tracks') showView('split'); },
    openSong: s => songActions.onLoad(upToDate(s)), opening: () => { if (welcomeOpen) closeWelcome(); },
  });

  /** Copies the modules right after the last of them, with their own settings, and selects the copies. */
  const duplicateMods = useCallback((ids: string[], withCables: boolean) => {
    if (!ids.length) return;
    const r = pasteClip(patchRef.current, makeClip(patchRef.current, ids), ids[ids.length - 1], withCables);
    change(() => r.patch, `Duplicated ${what(ids)}`);
    setSelected(r.ids);
    reveal(r.ids);
    flash(`Duplicated ${what(ids)}${withCables ? ' with its input cables' : ''}.`);
  }, [patchRef, change, flash, what, reveal]);

  /** Bypasses the modules, or brings them back when they all are bypassed already, as one undo step. */
  const toggleBypass = useCallback((ids: string[]) => {
    if (!ids.length) return;
    const on = !ids.every(id => patchRef.current.modules.find(m => m.id === id)?.bypass);
    change(p => setBypass(p, ids, on), `${on ? 'Bypassed' : 'Brought back'} ${what(ids)}`);
    flash(on ? `Bypassed ${what(ids)}: effects pass their input straight through, other modules are silent. The same again (Ctrl+E) brings ${ids.length === 1 ? 'it' : 'them'} back.` : `${what(ids)} back in the sound.`);
  }, [patchRef, change, flash, what]);

  const closeSubEdit = useCallback(() => setSubEdit(null), []);
  /** The whole patch when the Edit dialog opened, and whether its changes have an undo step yet. */
  const subEditStart = useRef<{ patch: Patch; begun: boolean } | null>(null);
  useEffect(() => { subEditStart.current = subEdit ? { patch: rootRef.current, begun: false } : null; }, [subEdit, rootRef]);
  /**
   * Applies a change made in the Edit dialog. All of one visit's changes make one undo step; those made
   * right after wrapping join the wrap's own step, so one undo unpacks the new sub-patch.
   */
  const changeSub = useCallback((c: SubChange) => {
    const st = subEditStart.current;
    if (!subEdit || !st) return;
    if (!subEdit.isNew && !st.begun) { begin('Edited a sub-patch'); st.begun = true; }
    setRoot(r => subEdit.at.update(r, p => editSub(p, subEdit.id, c)));
  }, [subEdit, begin, setRoot]);
  /** Cancel in the Edit dialog: back to how the patch was when it opened, leaving no undo step. */
  const cancelSub = useCallback(() => {
    const st = subEditStart.current;
    if (!st) return;
    setRoot(st.patch);
    if (st.begun) discard();
  }, [setRoot, discard]);

  /** Wraps modules into a new sub-patch where the first of them was, selects it and opens its Edit dialog. */
  const groupMods = useCallback((ids: string[]) => {
    if (!ids.length) return;
    const id = uid('sub');
    change(p => makeSub(p, p.modules.filter(m => ids.includes(m.id)).map(m => m.id), 'SUB', id), `Wrapped ${what(ids)} into a sub-patch`);
    setSelected([id]);
    setSubEdit({ id, isNew: true, at: hereRef.current });
    flash(`Wrapped ${what(ids)} into a sub-patch. Undo unpacks ${ids.length === 1 ? 'it' : 'them'} again.`);
  }, [change, flash, what, hereRef]);

  /** Unpacks the sub-patches among ids back into their modules, and selects those. */
  const ungroupMods = useCallback((ids: string[]) => {
    const subs = patchRef.current.modules.filter(m => ids.includes(m.id) && m.sub).map(m => m.id);
    if (!subs.length) { flash('Only a sub-patch can be ungrouped.'); return; }
    let p = patchRef.current, all: string[] = [];
    for (const id of subs) { const r = ungroup(p, id, t => uid(t)); p = r.patch; all = [...all, ...r.ids]; }
    change(() => p, subs.length === 1 ? 'Unpacked a sub-patch' : `Unpacked ${subs.length} sub-patches`);
    setSelected(all);
    flash(`Unpacked ${subs.length === 1 ? 'the sub-patch' : `${subs.length} sub-patches`} into ${all.length} modules. Make sub-patch (Ctrl+G) wraps them again.`);
  }, [change, flash, patchRef]);

  /** Initializes or randomizes the knobs of modules (see core/moduleOps), as one undo step. */
  const setKnobs = useCallback((ids: string[], random: boolean) => {
    change(p => setKnobsIn(p, ids, random), `${random ? 'Randomized' : 'Initialized'} ${what(ids)}`);
    flash(`${random ? 'Randomized' : 'Initialized'} ${what(ids)}. Undo brings the old settings back.`);
  }, [change, flash, what]);

  const removeMods = useCallback((ids: string[]) => {
    if (!ids.length) return;
    const set = new Set(ids);
    const name = what(ids);
    change(p => ({ ...p, modules: p.modules.filter(m => !set.has(m.id)), cables: p.cables.filter(c => !set.has(c.from.m) && !set.has(c.to.m)) }), `Removed ${name}`);
    setSelected([]);
    flash(`Removed ${name}. Undo brings ${ids.length === 1 ? 'it' : 'them'} back.`);
  }, [change, flash, what]);

  const changeMulti = useCallback<Actions['changeMulti']>((mid, fn, label) => {
    const next = (p: Patch): Patch => ({ ...p, modules: p.modules.map(m => (m.id === mid ? { ...m, multi: sanitizeMulti(fn(m.multi ?? EMPTY_MULTI)) } : m)) });
    if (label) change(next, label); else setPatch(next);
  }, [change, setPatch]);

  /** Loads an audio file as a sample of this browser and puts it into the instrument, as one undo step. put: the change that does, for the sample's id. */
  const loadFile = useCallback((file: File, put: (id: string) => (p: Patch) => Patch) => {
    engine.resume();
    flash(`Loading “${file.name}”…`);
    file.arrayBuffer()
      .then(bytes => addSample(engine.ctx, file.name, bytes))
      .then(({ id, saved }) => {
        change(put(id), `Loaded the sample “${sampleName(id)}”`);
        flash(saved ? `Loaded “${sampleName(id)}”.` : `Loaded “${sampleName(id)}”, but this browser will not keep it after a reload. Export the instrument to keep it.`);
      })
      .catch((err: Error) => flash(err.message || 'That file could not be loaded.'));
  }, [engine, flash, change]);

  const actions: Actions = useMemo(() => ({
    engine,
    begin,
    setParam: (mid, k, v) => knobs.set(hereRef.current, mid, k, v),
    touchKnob: knobs.touch,
    turnKnob: (mid, k, v) => knobs.turn(hereRef.current, mid, k, v),
    grabKnob: (mid, k, held) => knobs.grab(hereRef.current, mid, k, held),
    automate,
    removeLine,
    storeScene: (mid, slot) => change(p => storeScene(p, mid, slot), `Stored scene ${slot}`),
    recallScene: (mid, slot) => change(p => recallScene(p, mid, slot), `Recalled scene ${slot}`),
    clearScene: (mid, slot) => change(p => clearScene(p, mid, slot), `Cleared scene ${slot}`),
    setCode: (mid, code) => change(p => ({ ...p, modules: p.modules.map(m => (m.id === mid ? { ...m, code } : m)) }), `Changed the code of ${what([mid])}`),
    setText: (mid, text) => setPatch(p => withNoteText(p, mid, text)),
    setName: (mid, raw) => {
      const name = moduleName(raw);
      change(p => ({ ...p, modules: p.modules.map(m => (m.id !== mid ? m : name ? { ...m, name } : (({ name: _n, ...rest }) => rest)(m))) }), name ? `Named a module “${name}”` : 'Took away a module’s name');
    },
    libraryChanged,
    reg: (key, el) => { if (el) jacks.set(key, el); else jacks.delete(key); },
    cableColor: (mid, port, out) => {
      const at = patchRef.current.cables.filter(c => { const e = out ? c.from : c.to; return e.m === mid && e.p === port; });
      return at[at.length - 1]?.color;
    },
    remove: mid => change(p => ({ ...p, modules: p.modules.filter(m => m.id !== mid), cables: p.cables.filter(c => c.from.m !== mid && c.to.m !== mid) }), `Removed ${what([mid])}`),
    jackMenu: (x, y, mid, port, out) => {
      const here = (c: Cable) => { const e = out ? c.from : c.to; return e.m === mid && e.p === port; };
      if (patchRef.current.cables.some(here)) change(p => ({ ...p, cables: p.cables.filter(c => !here(c)) }), `Unplugged a jack of ${what([mid])}`);
      else if (!out) setInputMenu({ x, y, to: { m: mid, p: port } });
    },
    jackDown: (e, m, p, out) => {
      if (e.button !== 0) return;
      if (dragRef.current) { e.preventDefault(); e.stopPropagation(); return; } // one drag at a time: letting go ends it
      e.preventDefault();
      e.stopPropagation();
      const pt = toRack(e.clientX, e.clientY);
      const cs = patchRef.current.cables;
      // The cable plugged here: with several, the most recently patched one
      const ex = [...cs].reverse().find(c => (out ? c.from : c.to).m === m && (out ? c.from : c.to).p === p);
      // Touch and pen: a double tap on a plugged jack pulls out its newest cable, as a right-click does
      if (ex && e.pointerType !== 'mouse' && isDoubleTap(`${m}:${p}:${out ? 'o' : 'i'}`, e)) {
        window.clearTimeout(longPress.current);
        removeCable(ex.id);
        return;
      }
      if (!ex || e.ctrlKey || e.metaKey) {
        // New cable from this jack: an empty one, or with Ctrl / ⌘ one that keeps its existing cables
        const fixed = { m, p }, { clientX: x, clientY: y } = e;
        setDrag({ fixed, fixedOut: out, color: nextColor(), pt });
        // Touch and pen have no right button: holding the finger still on an empty input opens its menu instead
        window.clearTimeout(longPress.current);
        if (!ex && !out && e.pointerType !== 'mouse') longPress.current = window.setTimeout(() => {
          const d = dragRef.current;
          if (d?.fixed !== fixed || Math.hypot(d.pt.x - pt.x, d.pt.y - pt.y) > LONG_PRESS_SLOP) return;
          setDrag(null);
          navigator.vibrate?.(15);
          setInputMenu({ x, y, to: fixed });
        }, LONG_PRESS);
      } else {
        // Pick up this end of the cable; the far end stays plugged in
        begin('Moved a cable');
        setPatch(q => ({ ...q, cables: q.cables.filter(c => c.id !== ex.id) }));
        setDrag(out ? { fixed: ex.to, fixedOut: false, color: ex.color, pt, moved: ex } : { fixed: ex.from, fixedOut: true, color: ex.color, pt, moved: ex });
        // Touch and pen have no Ctrl key: holding the finger still instead puts the cable back and
        // starts a new one from this jack
        window.clearTimeout(longPress.current);
        if (e.pointerType !== 'mouse') {
          const jack = jackNear(e.clientX, e.clientY);
          longPress.current = window.setTimeout(() => {
            const d = dragRef.current;
            if (d?.moved?.id !== ex.id || Math.hypot(d.pt.x - pt.x, d.pt.y - pt.y) > LONG_PRESS_SLOP) return;
            setPatch(q => ({ ...q, cables: [...q.cables, ex] }));
            discard(); // the new cable makes its own undo step when it is plugged in
            setDrag({ fixed: { m, p }, fixedOut: out, color: nextColor(), pt: d.pt });
            navigator.vibrate?.(15);
            if (jack) { jack.classList.remove('lp'); void jack.offsetWidth; jack.classList.add('lp'); }
          }, LONG_PRESS);
        }
      }
    },
    help: toggleModuleHelp,
    setSample: (mid, id) => change(p => ({ ...p, modules: p.modules.map(m => (m.id === mid ? { ...m, sample: id || undefined } : m)) }), `Chose a sample for ${what([mid])}`),
    changeMulti,
    changeKit: (mid, fn, label) => { const next = (p: Patch) => withKit(p, mid, fn); if (label) change(next, label); else setPatch(next); },
    setWave: (mid, wave, label) => {
      const next = (p: Patch): Patch => ({ ...p, modules: p.modules.map(m => (m.id === mid ? { ...m, wave: keptWave(wave) } : m)) });
      if (label) change(next, label); else setPatch(next);
    },
    undo, redo, say: flash,
    loadZones: (mid, files, at) => {
      engine.resume();
      flash(files.length === 1 ? `Loading “${files[0].name}”…` : `Loading ${files.length} files…`);
      void loadZones(engine.ctx, files, at).then(({ fn, label, says }) => { if (fn) changeMulti(mid, fn, label); flash(says); });
    },
    findNotes: mid => {
      const multi = patchRef.current.modules.find(m => m.id === mid)?.multi;
      if (!multi?.zones.length) return;
      flash('Finding the notes…');
      void findNotes(engine.ctx, multi).then(({ fn, label, says }) => { if (fn) changeMulti(mid, fn, label); flash(says); });
    },
    song: () => songRef.current,
    manageSamples: openSamples,
    showSample,
    analyse: s => analyse(s),
    loadSample: (mid, file) => loadFile(file, id => p => ({ ...p, modules: p.modules.map(m => (m.id === mid ? { ...m, sample: id } : m)) })),
    loadDrum: (mid, note, file) => loadFile(file, id => p => withKit(p, mid, k => withDrumPlaying(k, note, { sample: id }))),
    modDown: (e, mid) => {
      if (e.button !== 0) return;
      e.preventDefault();
      setMoving(mid);
      window.clearTimeout(modPress.current?.timer);
      const { clientX: x, clientY: y } = e;
      // Touch and pen have no right button: holding a finger still on the name opens the module menu
      const timer = e.pointerType === 'mouse' ? 0 : window.setTimeout(() => {
        modPress.current = null;
        setMoving(null);
        navigator.vibrate?.(15);
        setModMenu({ x, y, mid });
      }, LONG_PRESS);
      modPress.current = { mid, x, y, add: addsToSelection(e), timer };
    },
    midiLearn: (mid, p) => {
      engine.resume();
      setLearn({ m: mid, p, at: hereRef.current });
      flash('Move a knob or slider on your MIDI controller to play this knob. Esc cancels.');
    },
    controllerKnob: (mid, p, n) => {
      changeRoot(r => chooseKnob(r, hereRef.current, mid, p, n), n ? `Gave a knob to controller knob ${n}` : 'Took a knob from the controller');
      flash(n ? `Knob ${n} of the controller moves this one now.` : 'The app chooses again what that knob of the controller moves.');
    },
    midiUnmap: (mid, p) => change(q => removeMidi(q, mid, p), 'Unmapped a MIDI controller'),
    modMenu: (x, y, mid) => {
      window.clearTimeout(modPress.current?.timer);
      modPress.current = null;
      setMoving(null);
      setModMenu({ x, y, mid });
    },
    engineId: inEngine,
    openSub,
  }), [engine, undo, redo, begin, change, loadFile, changeRoot, discard, openSamples, showSample, analyse, songRef, flash, jacks, patchRef, setPatch, dragRef, toRack, isDoubleTap, removeCable, hereRef, inEngine, openSub, libraryChanged, knobs, automate, removeLine, what, changeMulti]);

  // Touch and pen: a press within reach of a jack starts the cable drag from that jack, even when the
  // contact point is on its label, the panel or a cable end rather than exactly on the jack.
  const jackDownRef = useLatest(actions.jackDown);
  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || !e.isPrimary) return;
      const t = e.target as Element | null;
      if (t?.closest?.(TOUCH_OWN)) return;
      const j = jackNear(e.clientX, e.clientY);
      if (!j) return;
      if (t) touchLock.current?.(t); // before the drag re-renders the rack
      jackDownRef.current(e, j.dataset.m!, j.dataset.p!, j.dataset.dir === 'o'); // also stops the event
    };
    addEventListener('pointerdown', down, true);
    return () => removeEventListener('pointerdown', down, true);
  }, [jackDownRef, touchLock]);

  // Cable dragging
  const dragging = drag !== null;
  useEffect(() => {
    if (!dragging) return;
    const mv = (e: PointerEvent) => setDrag(d => d && { ...d, pt: toRack(e.clientX, e.clientY) });
    /** Ends the drag. A picked-up cable that was not re-plugged goes back to its jack, and its undo step is dropped. */
    const finish = (plugged: boolean) => {
      const d = dragRef.current;
      setDrag(null);
      if (!d?.moved || plugged) return;
      const back = d.moved;
      setPatch(q => ({ ...q, cables: [...q.cables, back] }));
      discard();
    };
    /** Drops the cable end at a point: exactly on a jack for a mouse, within a fingertip's reach for touch. */
    let done = false;
    const drop = (x: number, y: number, touch: boolean) => {
      if (done) return;
      done = true;
      const d = dragRef.current;
      const el = !d ? null : touch ? jackNear(x, y, d.fixedOut ? 'i' : 'o') : jackAt(x, y);
      if (!d || !el) return finish(false); // let go away from a jack
      const end = { m: el.dataset.m!, p: el.dataset.p! }, out = el.dataset.dir === 'o';
      finish(out !== d.fixedOut && connect(out ? end : d.fixed, out ? d.fixed : end, d.color, !d.moved));
    };
    const up = (e: PointerEvent) => drop(e.clientX, e.clientY, e.pointerType !== 'mouse');
    const cancel = () => { if (!done) { done = true; finish(false); } }; // window left, Escape, or touch taken over
    // Safari may cancel a touch's pointer events mid-drag when it guesses the finger is scrolling; the
    // drag then goes on with the touch events (see the touch lock), so only a mouse or pen cancel ends it
    const pcancel = (e: PointerEvent) => { if (e.pointerType !== 'touch') cancel(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') cancel(); };
    touchDrag.current = {
      move: (x, y) => setDrag(d => d && { ...d, pt: toRack(x, y) }),
      end: (x, y, cancelled) => (cancelled ? cancel() : drop(x, y, true)),
    };
    addEventListener('pointermove', mv);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', pcancel);
    addEventListener('blur', cancel);
    addEventListener('keydown', esc);
    return () => {
      touchDrag.current = null;
      removeEventListener('pointermove', mv);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', pcancel);
      removeEventListener('blur', cancel);
      removeEventListener('keydown', esc);
    };
  }, [dragging, connect, dragRef, discard, setPatch, touchDrag, toRack]);

  // Module reordering
  useEffect(() => {
    if (!moving) return;
    /**
     * The drag once the pointer has moved past the click distance. ids: the modules carried, in rack order;
     * the grabbed one alone, or the whole selection when the grabbed module is part of it. They float side
     * by side, each offs[i] screen pixels right of where the grabbed module would be.
     */
    let d: { ids: string[]; offs: number[]; order: string[]; x: number; y: number; gx: number; gy: number } | null = null;
    let raf = 0;
    const show = () => {
      if (!d) { setModDrag(null); return; }
      const lifts: Record<string, Lift> = {};
      d.ids.forEach((id, i) => { lifts[id] = { x: d!.x + d!.offs[i], y: d!.y, gx: d!.gx, gy: d!.gy }; });
      setModDrag({ order: d.order, lifts });
    };
    /**
     * Makes room for the dragged modules next to the module under the pointer: before it while the pointer
     * is on its left half, after it on its right half. Moving the dragged modules past a neighbour shifts
     * that neighbour's middle away from the pointer, so the order stays put even when they differ in width.
     */
    const isBreak = (id: string) => { const m = patchRef.current.modules.find(x => x.id === id); return !!m && !!defOf(m).rowBreak; };
    const reorder = () => {
      if (!d) return;
      const el = (document.elementFromPoint(d.x, d.y) as HTMLElement | null)?.closest<HTMLElement>('[data-mod]');
      const target = el?.dataset.mod, [only] = d.ids;
      // A NEW ROW strip carried along the empty end of a row makes room there for the modules after it
      if (!target && d.ids.length === 1 && rack.current && isBreak(only)) {
        d.order = [...stripOrder(rack.current, d.order, only, d.x, d.y, isBreak)];
        return;
      }
      if (!target || d.ids.includes(target) || !d.order.includes(target)) return;
      const r = el!.getBoundingClientRect();
      const order = d.order.filter(id => !d!.ids.includes(id));
      order.splice(order.indexOf(target) + (d.x > r.left + r.width / 2 ? 1 : 0), 0, ...d.ids);
      if (order.some((id, i) => id !== d!.order[i])) d.order = order;
    };
    /** Scrolls the rack while the pointer is near its top or bottom edge, so a module can be carried anywhere. */
    const autoScroll = () => {
      raf = 0;
      const s = scroller.current;
      if (!d || !s) return;
      const r = s.getBoundingClientRect(), edge = 48;
      const v = d.y < r.top + edge ? -(r.top + edge - d.y) : d.y > r.bottom - edge ? d.y - (r.bottom - edge) : 0;
      if (!v) return;
      const before = s.scrollTop;
      s.scrollTop += Math.max(-24, Math.min(24, v / 2));
      if (s.scrollTop !== before) { reorder(); show(); }
      raf = requestAnimationFrame(autoScroll);
    };
    const move = (e: PointerEvent) => {
      const pr = modPress.current;
      const far = !pr || Math.hypot(e.clientX - pr.x, e.clientY - pr.y) > LONG_PRESS_SLOP;
      if (pr?.timer && far) { window.clearTimeout(pr.timer); pr.timer = 0; }
      if (!d) {
        if (!far) return;
        const el = rack.current?.querySelector<HTMLElement>(`[data-mod="${moving}"]`);
        if (!el) return;
        const r = el.getBoundingClientRect(), x0 = pr?.x ?? e.clientX, y0 = pr?.y ?? e.clientY;
        const order = patchRef.current.modules.map(m => m.id), sel = selectedRef.current;
        const ids = sel.length > 1 && sel.includes(moving) ? order.filter(id => sel.includes(id)) : [moving];
        // Side by side in rack order, as they will land (modules in a rack row touch, with no gap)
        const widths = ids.map(id => rack.current?.querySelector(`[data-mod="${id}"]`)?.getBoundingClientRect().width ?? 0);
        const at = (i: number) => widths.slice(0, i).reduce((a, w) => a + w, 0);
        const offs = ids.map((_, i) => at(i) - at(ids.indexOf(moving)));
        d = { ids, offs, order, x: e.clientX, y: e.clientY, gx: x0 - r.left, gy: y0 - r.top };
      }
      d.x = e.clientX; d.y = e.clientY;
      reorder();
      show();
      if (!raf) raf = requestAnimationFrame(autoScroll);
    };
    const end = (e: PointerEvent | null) => {
      const pr = modPress.current;
      modPress.current = null;
      if (pr) window.clearTimeout(pr.timer);
      if (!d && pr && e) {
        // A click on the name selects the module; with Shift, Ctrl or ⌘ it is added to or taken from the selection
        const mid = pr.mid;
        setSelected(s => (pr.add ? (s.includes(mid) ? s.filter(x => x !== mid) : [...s, mid]) : [mid]));
      } else if (d && e) {
        const order = d.order;
        change(p => {
          const byId = new Map(p.modules.map(m => [m.id, m]));
          const mods = order.map(id => byId.get(id)!).filter(Boolean);
          if (mods.length !== p.modules.length || mods.every((m, i) => m === p.modules[i])) return p; // unchanged
          return { ...p, modules: mods };
        }, `Moved ${what(d.ids)}`);
      }
      d = null;
      setModDrag(null);
      setMoving(null);
    };
    const up = (e: PointerEvent) => end(e);
    const cancel = () => end(null);
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && d) { e.stopPropagation(); cancel(); } };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', cancel);
    addEventListener('keydown', esc, true);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); removeEventListener('keydown', esc, true);
      setModDrag(null);
    };
  }, [moving, change, patchRef, selectedRef, rack, scroller, what]);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input,textarea,select,[role=dialog],[role=menu],.modmenu,.pm-over')) return;
      const k = e.key.toLowerCase();
      // With the rack out of sight, or the keys in the track list, nothing in the rack may change
      const elsewhere = getSettings().view === 'tracks' || getSettings().present || !!(e.target as HTMLElement)?.closest?.('.trk-pane,.roll');
      if (!(e.ctrlKey || e.metaKey)) {
        if (elsewhere) return;
        if (k === 'escape' && learnRef.current) { setLearn(null); flash('MIDI learn cancelled.'); }
        else if (k === 'escape' && selectedRef.current.length) setSelected([]);
        else if (k === 'escape' && !hereRef.current.isRoot) leaveTo(hereRef.current.depth - 1);
        else if ((k === 'delete' || k === 'backspace') && sel().length) { e.preventDefault(); removeMods(sel()); }
        return;
      }
      if (e.altKey) return;
      if (k === 's') { e.preventDefault(); if (e.shiftKey) quickSave(); else saveSong(); return; }
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return; }
      if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); return; }
      if (elsewhere) return;
      // Leave Ctrl+C alone while text is selected, so text can still be copied
      const textSelected = !!getSelection()?.toString();
      // With no module selected, the whole instrument
      if (k === 'c' && !textSelected) { e.preventDefault(); if (sel().length) copyMods(sel()); else flash(copyInstrument(rootRef.current)); }
      else if (k === 'v') { const s = sel(); appClipboard.ask(only('modules', (x, shift) => pasteMods(s.length ? s[s.length - 1] : null, shift, x.clip)), e.shiftKey); }
      else if (k === 'd' && sel().length) { e.preventDefault(); duplicateMods(sel(), e.shiftKey); }
      else if (k === 'e' && sel().length) { e.preventDefault(); toggleBypass(sel()); }
      else if (k === 'g' && sel().length) { e.preventDefault(); if (e.shiftKey) ungroupMods(sel()); else groupMods(sel()); }
      else if (k === 'a' && !textSelected) { e.preventDefault(); setSelected(patchRef.current.modules.map(m => m.id)); }
    };
    addEventListener('keydown', kd);
    return () => removeEventListener('keydown', kd);
  }, [undo, redo, quickSave, saveSong, sel, copyMods, pasteMods, duplicateMods, removeMods, toggleBypass, groupMods, ungroupMods, selectedRef, patchRef, learnRef, flash, hereRef, leaveTo, rootRef]);

  const rectSel = useRectSelect({ rack, scroller, selected: getSelected, setSelected, touchLock, touchDrag });

  /** How many of each module type the rack holds, for the Instrument menu's badges. */
  const rackCounts = useCallback(() => {
    const n = new Map<ModType, number>();
    for (const m of patchRef.current.modules) n.set(m.type, (n.get(m.type) ?? 0) + 1);
    return n;
  }, [patchRef]);

  /** Channels per jack, for drawing polyphonic cables. */
  const polyCables = useMemo((): PolyLayout => {
    if (!hasSubs(root)) return polyLayout(patch);
    // With sub-patches, channels are worked out on the whole patch as played; a sub-patch jack takes
    // the width of the inner jack behind it, and inside a sub-patch ids get its prefix
    const flat = polyLayout(flatten(root)), pre = here.prefix;
    const at = (m: string, p: string, out: boolean, f: (m: string, p: string) => number) => { const e = flatJack(patch, m, p, out); return e ? f(pre + e.m, e.p) : 1; };
    return {
      voices: id => flat.voices(pre + id),
      outChannels: (m, p) => at(m, p, true, flat.outChannels),
      inChannels: (m, p) => at(m, p, false, flat.inChannels),
    };
  }, [patch, root, here]);
  /** The jacks that carry several channels, which look different. */
  const wide = useMemo(() => wideJacks(patch, polyCables), [patch, polyCables]);
  /** Live signal strength at a jack, for its tooltip. */
  const jackVolts = useCallback((m: string, p: string, out: boolean) => {
    const pt = patchRef.current, flat = flatten(rootRef.current);
    // A sub-patch's jack reads the inner jack behind it; inside a sub-patch, ids get its prefix
    const inner = flatJack(pt, m, p, out);
    const fe = inner && { m: hereRef.current.prefix + inner.m, p: inner.p };
    const played = (id: string) => engineId(trackRef.current.id, id);
    // A bypassed module's jacks have no cables in the engine: show the signal that passes through them
    const v = !fe ? null : flat.modules.find(x => x.id === fe.m)?.bypass
      ? (src => src && engine.volts(played(src.m), src.p, true))(bypassedSignal(flat, fe.m, fe.p, out))
      : engine.volts(played(fe.m), fe.p, out);
    // A plugged jack whose cable bypass took out of the sound reads silent, not unplugged
    return v ?? (pt.cables.some(c => (out ? c.from : c.to).m === m && (out ? c.from : c.to).p === p) ? 0 : null);
  }, [engine, patchRef, rootRef, hereRef, trackRef]);

  /** The modules in the order shown: while one is dragged, the order it would land in. */
  const shownModules = (() => {
    if (!modDrag) return patch.modules;
    const byId = new Map(patch.modules.map(m => [m.id, m]));
    const inOrder = modDrag.order.flatMap(id => byId.get(id) ?? []);
    return [...inOrder, ...patch.modules.filter(m => !modDrag.order.includes(m.id))];
  })();

  const menuMod = modMenu ? patch.modules.find(m => m.id === modMenu.mid) : undefined;
  const menuInput = inputMenu ? patch.modules.find(m => m.id === inputMenu.to.m) : undefined;
  const menuCable = cableMenu ? patch.cables.find(c => c.id === cableMenu.id) : undefined;
  /** What the open menu acts on: the selection if the module is part of it, else the module alone. */
  const menuIds = !menuMod ? [] : selected.includes(menuMod.id) ? patch.modules.filter(m => selected.includes(m.id)).map(m => m.id) : [menuMod.id];

  /** The menu entries for a module, or for the selection it is part of. */
  const modMenuItems = (ids: string[]): ModMenuItem[] => {
    const n = ids.length > 1 ? ` ${ids.length} modules` : '';
    const subs = patch.modules.filter(m => ids.includes(m.id) && m.sub);
    // Presets are for one module at a time
    const presets = ids.length === 1 && patch.modules.some(m => m.id === ids[0] && hasPresets(m));
    return [
      { act: 'copy', label: `Copy${n}`, keys: 'Ctrl+C' },
      { act: 'dup', label: `Duplicate${n}`, keys: 'Ctrl+D' },
      { act: 'dupc', label: `Duplicate${n} with cables`, keys: 'Ctrl+Shift+D' },
      ...pasteItems('Paste after this', undefined, { act: 'pastec', label: 'Paste after this with cables' }),
      { act: 'bypass', label: ids.every(id => patch.modules.find(m => m.id === id)?.bypass) ? `Stop bypassing${n}` : `Bypass${n}`, keys: 'Ctrl+E', sep: true },
      { act: 'group', label: `Make sub-patch${n ? ' of' + n : ''}`, keys: 'Ctrl+G', sep: true },
      ...subMenu('subpatch', 'Sub-patch', subs.length ? [
        ...(subs.length === 1 ? [{ act: 'opensub', label: 'Open sub-patch', keys: 'Double-click' }, { act: 'editsub', label: 'Jacks and knobs…' }] : []),
        { act: 'ungroup', label: subs.length > 1 ? `Ungroup ${subs.length} sub-patches` : 'Ungroup', keys: 'Ctrl+Shift+G' },
        ...(subs.length === 1 ? [{ act: 'savesub', label: 'Save to My sub-patches' }] : []),
        ...(subs.length === 1 && isSavedSub(subs[0].sub!.name) ? [{ act: 'forgetsub', label: 'Remove from My sub-patches' }] : []),
      ] : []),
      ...(ids.length === 1 && patch.modules.some(m => m.id === ids[0] && !onlyArranges(defOf(m))) ? [{ act: 'properties', label: 'Module properties…', sep: true }] : []),
      ...(presets ? [{ act: 'presets', label: 'Presets…' }] : []),
      ...subMenu('knobs', 'Knobs', [{ act: 'init', label: `Initialize${n}` }, { act: 'rand', label: `Randomize${n}` }]),
      { act: 'all', label: 'Select all modules', keys: 'Ctrl+A', sep: true },
      { act: 'remove', label: `Remove${n || ' module'}`, keys: 'Del' },
    ];
  };
  /** Runs a module menu entry on the given modules. */
  const runModMenu = useCallback((act: string, ids: string[]) => {
    const last = ids[ids.length - 1];
    if (act === 'copy') { setSelected(ids); copyMods(ids); }
    else if (act === 'dup' || act === 'dupc') duplicateMods(ids, act === 'dupc');
    else if (act === 'paste' || act === 'pastec') pasting.afterModule(last, act === 'pastec');
    else if (act === 'all') setSelected(patchRef.current.modules.map(m => m.id));
    else if (act === 'init' || act === 'rand') setKnobs(ids, act === 'rand');
    else if (act === 'presets') setPresetFor(ids[0]);
    else if (act === 'properties') { const p = patchRef.current; showModules({ modules: p.modules.filter(m => m.id === ids[0]), patch: p }); }
    else if (act === 'remove') removeMods(ids);
    else if (act === 'bypass') toggleBypass(ids);
    else if (act === 'group') groupMods(ids);
    else if (act === 'ungroup') ungroupMods(ids);
    else if (act === 'editsub') setSubEdit({ id: ids[0], isNew: false, at: hereRef.current });
    else if (act === 'opensub') openSub(ids[0]);
    else if (act === 'savesub' || act === 'forgetsub') {
      const m = patchRef.current.modules.find(x => x.id === ids[0]);
      if (!m?.sub) return;
      if (act === 'forgetsub') deleteSaved(savedSubs, m.sub.name);
      else flash(saveSub(m) ? `Saved “${m.sub.name}” in My sub-patches: it is now in the Add module panel.` : 'This browser would not let the page store data.');
    }
  }, [copyMods, duplicateMods, pasting, removeMods, patchRef, setKnobs, toggleBypass, groupMods, ungroupMods, flash, hereRef, openSub, showModules]);

  return (
    <div className="app">
      <Defs />
      <header className="top">
        <h1 title={`${APP_NAME}: ${SLOGAN}`}><Logo /></h1>
        <Toolbar id="main" guide="main" nodes={{
          undo: <span className="tgroup"><UndoButtons history={history} onUndo={undo} onRedo={redo} onJump={jump} /></span>,
          view: <ViewSwitch view={settings.present ? null : settings.view} onView={pickView} />,
          select: touchThere && <SelectButton />,
          play: <PlayButtons engine={engine} />,
          record: <span className="tgroup tport"><RecordButton recording={recording} capture={capture} /></span>,
          metronome: <span className="tgroup tport"><MetronomeButton /></span>,
          loop: <LoopButton song={song} edits={history} />,
          place: <SongPlace engine={engine} song={song} edits={history} />,
          tempo: <SongTempo engine={engine} song={song} edits={history} />,
          mixer: <MixerButton engine={engine} />,
          lyrics: <PresentButton />,
          line: <BackToLine engine={engine} />,
          cpu: settings.showCpu && <LoadMeter engine={engine} song={song} resting={frozen.playing} loads={loads} track={track} onTrack={showTrack} onReveal={revealOne} />,
        }} last={<SettingsButton onOpen={openSettings} />} />
      </header>
      <div className={'main' + (guided ? '' : ' noguide') + (aiOn ? ' withai' : '')}>
        <SplitView view={layoutOf(settings.view, !!roll)} at={settings.splitAt} onView={pickView}
          cover={settings.present && <PresentView engine={engine} song={song} edits={history} flash={flash} />}
          tracks={<TrackList frozen={frozen} engine={engine} song={song} shownId={track.id} armed={recording.armed} live={recording.live} newSlot={recording.newSlot} onLaunch={recording.launch} open={roll} picks={picks} edits={history} actions={trackActions} songActions={{ ...songActions, onPaste: pasting.intoSong }} onOpen={editNotes} onFile={openFile} onAdd={onAddTrack} onSamples={openSamples} onSampleInfo={showSample} onAnalyse={analyse} onRebuild={rebuildClip} lines={lines.open} flash={flash} />}
          instrument={(
          <div className="lower-pane">
          {roll && !notesOpen && <RecordingEditor key={home.slot ? roll : opened!.track} engine={engine} song={home.song} clipId={roll} opened={opened!} picks={picks} edits={home.edits} grid={home.slot ? { song, launch: recording.launch } : undefined} recording={recording}
            flash={flash} onOpen={editNotes} onSampleInfo={showSample} onAnalyse={analyse} onRebuild={rebuildClip} onClose={closeRoll} />}
          {roll && notesOpen && <PianoRoll key={roll} engine={engine} song={home.song} clipId={roll} edits={home.edits} grid={home.slot ? { song, edits: history, launch: recording.launch } : undefined} recording={recording} flash={flash} onOpen={editNotes} onClose={closeRoll} />}
          <div className={'rack-pane' + (roll ? ' covered' : '')}>
            <RackBar of={{ track, engine, armed: recording.armed === track.id, off: !isOn(song, track), lines: lines.open, edits: history, onArm: trackActions.onArm }} zoom={zoom} zoomTo={zoomTo}
              menu={<>
                <InstrumentMenu name={name} patch={root} onLoad={load} onNew={from => beginNew(track, from)} onReload={reloading(track.id)} onAction={menuAction} inRack={rackCounts} />
                {!track.isGroup && <InstrumentArrows name={trackName(track)} category={root.category} onStep={by => stepInstrument(track.id, by)} />}
                {settings.showCpu && isOn(song, track) && !frozen.playing.has(track.id) && <TrackLoad load={loads.get(track.id)} />}</>} />
            <KnobBar root={root} view={controllerView} heard={knobs.heard} onReveal={revealOne} />
          <WithPalette palette={<ModulePalette inRack={patch.modules.map(m => m.type).join('\n')} onAdd={onAddModule} onAddSub={onAddSub} onLibraries={openLibraries} />}>
          <div className="scroller" ref={scroller} onPointerDown={rectSel.onPointerDown}>
            {frozen.playing.has(track.id) && <FrozenNote onThaw={() => freeze(track.id, false)} />}
            {!here.isRoot && <SubNav names={here.names(root)} onGo={leaveTo}
              onEdit={() => setSubEdit({ id: here.last!, isNew: false, at: here.parent() })} />}
            <div className={'zoombox' + (zoom !== 1 ? ' zoomed' : '')} ref={box}>
            <div className={'rack' + (moving ? ' reorder' : '') + (zoom !== 1 ? ' zoomed' : '')} ref={rack}
              style={zoom !== 1 ? { '--z': zoom } as React.CSSProperties : undefined}>
              {rectSel.box && <div className="selbox" style={{ left: rectSel.box.x, top: rectSel.box.y, width: rectSel.box.w, height: rectSel.box.h }} />}
              <DrumLayoutContext.Provider value={root.drums}>
              {shownModules.map(m => <Panel key={`${track.id}:${m.id}`} mod={m} a={actions} dragDir={drag ? (drag.fixedOut ? 'o' : 'i') : null}
                selected={selected.includes(m.id)} lift={modDrag?.lifts[m.id] ?? null} learn={learn?.m === m.id && learn.at.equals(here) ? learn.p : null}
                ports={view.boundary.get(m.id)} was={wasModules?.get(m.id)} feeds={feeds.get(m.id)} wide={wide.get(m.id)} />)}
              </DrumLayoutContext.Provider>
              <Cables rack={rack} jacks={jacks} cables={patch.cables} poly={polyCables} drag={drag}
                onCableMenu={(x, y, id) => setCableMenu({ x, y, id })}
                onCableCycle={id => change(p => recolorCable(p, id, nextCableColor(p.cables.find(c => c.id === id)?.color ?? '', getSettings().cablePalette)), 'Changed a cable’s colour')}
                onDelete={id => change(p => ({ ...p, cables: p.cables.filter(c => c.id !== id) }), 'Removed a cable')}
                onJackDown={(e, j) => actions.jackDown(e, j.dataset.m!, j.dataset.p!, j.dataset.dir === 'o')}
                onCableTap={(e, id) => { if (isDoubleTap('cable:' + id, e)) removeCable(id); }} />
            </div>
            </div>
          </div>
          </WithPalette>
          </div>
          </div>
          )} />
        {/* With the piano roll open, its track is played from the keyboards too, as is an instrument on the rack that has no KEYS to hear them, such as one with a sequencer or TRACK IN */}
        {(recording.armed || notesOpen || keysPlayIt) && <ArmedInput engine={engine} trackId={recording.armed ?? track.id} />}
        <MidiKeysInput engine={engine} trackId={recording.armed ?? track.id} ask={!!(recording.armed || notesOpen)} />
        <LaunchPads engine={engine} song={song} shown={track.id} launch={recording.launch} />
        <PadInput engine={engine} song={song} shown={track.id} />
        <ControllerInput engine={engine} song={song} track={track} edits={history} recording={recording} view={controllerView} learning={!!learn}
          show={trackActions.onShow} load={load} knobs={knobs} flash={flash} />
        {guided && <ControllerGuide key={guided.port} device={guided} onHide={() => setSettings({ controllerGuide: false })} />}
        <AssistantDock assistant={assistant} />
      </div>
      {/* The instrument alone has no place in the song to tell of, unless a clip is open over it */}
      {!settings.present && (settings.view !== 'instrument' || !!roll) && <StatusBar song={song} transport={engine.transport} />}
      {(learn || hasMidiMaps(root)) && <MidiMapper key={track.id} patchRef={rootRef} learn={learn} onLearned={learned} knobs={knobs}
        onWait={(knob, way) => flash(`Turn it ${way} until it meets ${knob}: then it moves the knob.`)} />}
      {cableMenu && menuCable && <CableMenu x={cableMenu.x} y={cableMenu.y} cable={menuCable} title={cableTitle(patch, menuCable)} onClose={closeCableMenu}
        onColor={col => change(p => recolorCable(p, cableMenu.id, col), 'Changed a cable’s colour')} onRemove={() => removeCable(cableMenu.id)} />}
      {inputMenu && menuInput && <TrackPatchMenu x={inputMenu.x} y={inputMenu.y} title={jackTitle(menuInput, inputMenu.to.p)} kind={defOf(menuInput).inputs.find(i => i.id === inputMenu.to.p)?.kind ?? 'cv'}
        onClose={closeInputMenu} onPick={jack => patchTrack(jack, inputMenu.to, jackTitle(menuInput, inputMenu.to.p))} />}
      {menuMod && (
        <ModuleMenu x={modMenu!.x} y={modMenu!.y} color={menuIds.length > 1 ? undefined : defOf(menuMod).color}
          purpose={menuIds.length > 1 ? undefined : specOf(menuMod).doc.purpose} onClose={closeModMenu} items={modMenuItems(menuIds)} onPick={act => runModMenu(act, menuIds)}
          title={menuIds.length > 1 ? `${menuIds.length} selected modules` : menuMod.sub ? `${menuMod.sub.name} · sub-patch` : defOf(menuMod).full} />
      )}
      {subLibsOpen && <LibrariesDialog ctx={engine.ctx} onChanged={libraryChanged} onClose={closeSubLibs} />}
      {settingsOpen && <SettingsDialog song={song} onRecolor={recolor} onClose={closeSettings} onWelcome={() => { closeSettings(); setWelcomeOpen(true); }} onSamples={() => { closeSettings(); openSamples(); }} delay={engine.outputDelay} sampleRate={engine.ctx.sampleRate} />}
      {subEdit && (m => m?.sub && <SubEditor key={subEdit.id} mod={m} isNew={subEdit.isNew} onClose={closeSubEdit}
        onChange={changeSub} onCancel={cancelSub} />)(subEdit.at.in(root)?.modules.find(m => m.id === subEdit.id))}
      {presetFor && (m => m && <PresetDialog mod={m} title={m.type === 'script' ? 'SCRIPT' : defOf(m).name} onClose={closePresets}
        onLoad={pr => change(p => applyPreset(p, m.id, pr.state), `Loaded the preset “${pr.name}” into ${defOf(m).name}`)} />)(patch.modules.find(m => m.id === presetFor))}
      {dialog === 'samples' && <SamplesDialog ctx={engine.ctx} song={song} at={sampleAt} record={recordDeed} onUndo={undo} onClose={closeDialog} onTrack={showTrackOf} onRebuild={id => void rebuildSample(id)} onAnalyse={id => { setSampleAt(id); analyse({ sample: id }, 'samples'); }} />}
      {dialog === 'sample' && sampleAt && <SampleDialog id={sampleAt} ctx={engine.ctx} song={song} record={recordDeed} onManage={() => { closeProperties(); openSamples(sampleAt); }} onAnalyse={() => { closeProperties(); analyse({ sample: sampleAt }, 'sample'); }} onRebuild={() => { closeProperties(); void rebuildSample(sampleAt); }} onTrack={id => { closeProperties(); showTrackOf(id); }} onClose={closeDialog} />}
      {analysis && <AnalyseDialog subject={analysis.subject} ctx={engine.ctx} song={song} onClose={closeAnalysis} />}
      {matched && <MatchDialog ctx={engine.ctx} song={song} track={matched} onUse={(...given) => takeMatched(matched.id, ...given)} onClose={endMatching} />}
      {rebuilding && <RebuildDialog ctx={engine.ctx} subject={rebuilding} loop={assistant.loop} onRebuilt={showRebuilt} onClose={endRebuilding} />}
      {dialog === 'share' && <ShareDialog name={name} patch={root} onClose={closeDialog} />}
      {dialog === 'export' && <ExportDialog name={name} patch={root} sampleRate={engine.ctx.sampleRate} onClose={closeDialog} />}
      {dialog === 'song' && <SongDialog ctx={engine.ctx} song={song} of={{ song: 'now' }} onInstrument={openTip} onLoad={songActions.onLoad} onMidi={songActions.onMidi} onSaveMidi={() => setDialog('saveMidi')} onClose={closeDialog}
        onName={(n, fresh) => { if (fresh) begin('Renamed the song'); setSong(s => renameSong(s, n)); }}
        onOwn={() => changeSong(ownSong, `Made “${songName(song)}” your own song`)}
        onDesc={(d, fresh) => { if (fresh) begin('Changed the song’s description'); setSong(s => describeSong(s, d)); }}
        onCategory={c => changeSong(s => categorizeSong(s, c), 'Changed the song’s category')}
        onShare={() => setDialog('shareSong')} onExportAudio={() => setDialog('exportSong')} />}
      {dialog === 'shareSong' && <ShareSongDialog song={song} onClose={closeDialog} />}
      {dialog === 'exportSong' && <SongExportDialog song={song} sampleRate={engine.ctx.sampleRate} onClose={closeDialog} />}
      {dialog === 'modifySong' && <ModifyDialog song={song} loop={assistant.loop} onClose={closeDialog} onModify={how => { closeDialog(); assistant.improve(song, how); }} />}
      {(dialog === 'templates' || dialog === 'saveTemplate') && <TemplateDialog patch={root} saving={dialog === 'saveTemplate'} onClose={closeDialog} />}
      {dialog === 'saveMidi' && <MidiExportDialog song={song} onClose={closeDialog} />}
      {midi.opened?.kind === 'midi' && <MidiDialog file={midi.opened.file} name={midi.opened.name} song={song} loop={assistant.loop} onClose={midi.close}
        onOpen={(s, how) => openImported(s, '', how)} onAdd={addImported} />}
      {midi.opened?.kind === 'tracker' && <TrackerDialog ctx={engine.ctx} file={midi.opened.file} name={midi.opened.name} song={song} loop={assistant.loop} onClose={midi.close} onOpen={openImported} onAdd={addImported} />}
      {libOpen && <InstrumentDialog ctx={engine.ctx} name={name} patch={root} onInfo={editInfo} onOwn={() => changeRoot(ownInstrument, `Made “${name}” your own instrument`)} onLoad={load} onSample={showSample} onModules={showModules} onClose={closeLib}
        onShare={() => { closeLib(); setDialog('share'); }} onExportAudio={() => { closeLib(); setDialog('export'); }} />}
      <AssistantVeil on={history.transacting} onStop={() => assistant.loop.stop()} />
      {welcomeOpen && <WelcomeDialog onSong={welcomeSong} onInstrument={welcomeInstrument} onMidi={midiStart} onMidiFile={() => void midi.open(undefined, true)} onClose={closeWelcome} />}
      {beginning && <StartDialog engine={engine} name={songName(song)} beginning={beginning} onDone={begun} />}
      <DeviceOffer covered={welcomeOpen || !!beginning} onStart={midiStart} onGuide={() => setSettings({ controllerGuide: true })} />
      <StoredDialogs list={stored} ctx={engine.ctx} onOpen={openTip} onSample={showSample} onModules={showModules} onHelp={toggleModuleHelp} onClose={() => setStored(s => s.slice(0, -1))} />
      <HelpShown />
      <Tooltip volts={jackVolts} taps={JACK_TAPS} onOpen={openTip} />
      <RecordFlash engine={engine} recording={recording.recording} />
      {msg && <div className="toast" role="status">{keysIn(msg)}</div>}
    </div>
  );
}
