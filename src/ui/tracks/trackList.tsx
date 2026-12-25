// The Tracks view: the song's tracks, one row each, with its head at the left and its clips on a timeline beside
// it, under a ruler. Choosing a track shows its instrument in the rack. This file lays the parts out and
// keeps the scrolling and the zoom; the parts are in the files beside it.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Engine } from '../../audio/Engine';
import { sampleName } from '../../audio/samples';
import { instrumentName } from '../../core/instrumentInfo';
import { barAt, barsOf } from '../../core/bars';
import { barLengths, meterName } from '../../core/meter';
import { putMeter } from '../../core/meterEdits';
import { linesOfTrack, knobKey, type TrackLine } from '../../core/trackLines';
import { isMixPlace, masterLine, mixValue } from '../../core/mixLines';
import { ducksOf } from '../../core/ducking';
import { effectTracks, isEffectTrack } from '../../core/sends';
import { dbText } from '../../core/levels';
import { audioClip, GAIN_STEP_DB, gainDb, isAudioClip, MAX_GAIN_DB, MIN_GAIN_DB, wholeTake, withGain, withGainDb } from '../../core/audioClips';
import { splitPlace } from '../../core/clipCut';
import { withFades } from '../../core/clipFades';
import { withoutSpares } from '../../core/takeChoices';
import { canStack, stackTakes } from '../../core/takePicking';
import { crossfadeOverlaps, overlapWays } from '../../core/clipOverlap';
import type { SlotAt } from '../../core/launchCopy';
import { copyOfClips } from '../../core/trackCopy';
import type { MenuChild } from '../moduleMenu';
import type { BounceWhat } from '../../core/bounce';
import { allClips } from '../../core/slots';
import { addedTrack, loopSong, masterVol, MAX_SCENES, putClip, trackName, type Clip, type Song, type Track } from '../../core/song';
import { groupOf, groupsOf, membersOf, placeTrack, stepTrack } from '../../core/groups';
import { canGroupOnto, groupOnto } from '../../core/groupTrack';
import { canPlayChords, clipOfChords } from '../../core/chordTrack';
import { playsSeveral } from '../../core/songPlayback';
import { flatten } from '../../core/subpatch';
import { beatLine, gridOf, landingPlace, placedClips, snapDown, snapTo, spanOf, SNAPS, timelineBeats, ZOOMS, type Snap } from '../../core/timeline';
import { barBeat } from '../../core/songTime';
import { copyOfSlots, pasteSlots } from '../../core/launchCopy';
import { addScene, putSlot, sceneColor, sceneName, scenesOf, slotPlace } from '../../core/launchGrid';
import { clipsLabel, quoted } from '../../core/undoLabels';
import type { AnalyseSubject } from '../analysis/subject';
import { ModuleMenu } from '../moduleMenu';
import { HumanizeMenu, type HumanizeAt } from '../humanizeMenu';
import { humanTargets } from '../../core/humanize';
import { InstrumentPalette } from '../instrumentPalette';
import { WithPalette } from '../palette';
import { Toolbar } from '../toolbar';
import { useLatest } from '../hooks';
import type { LoadInstrument } from '../presetMenu';
import { getSettings, setSettings, useSettings } from '../settings';
import type { Lift } from '../lift';
import { useFileDrop } from '../midiImport/useMidiImport';
import { AUDIO_FILES, isAudioFile, keepAudioFile, placeAudioFile, sampleTake, saveTakeFile, type DropPlace, type KeptTake } from './audioTakes';
import { chooseFiles } from '../chooseFiles';
import { clipItems, LINKED_TIP } from './clipMenu';
import { Mixer } from './mixer';
import { SongMenu, type SongActions } from '../songMenu';
import type { OpenLines } from '../useLines';
import { followItems, pickFollow } from './followMenu';
import { Lane, type LaneHandlers } from './lane';
import { KeyButton, KeyMenu, type SongPart } from './keyMenu';
import { TransposeDialog } from './transposeDialog';
import type { Harmony } from '../../core/chordFollow';
import { barItems, barNumber, deleteLoopBars, InsertBarsMenu } from './barEdits';
import { barLines } from './barLines';
import { BounceDialog } from './bounceDialog';
import { MeterMenu } from './meterMarks';
import { ChordRow } from './chordRow';
import { LineRow } from './lineRow';
import { melodyFromTake } from './melodyFromTake';
import { NumberMenu } from './numberMenu';
import { OverlapDialog } from './overlapDialog';
import { pressDrag } from './pressDrag';
import { FitMenu } from './fitMenu';
import { RoundsMenu } from './roundsMenu';
import { mostTakes, TakeRows, useOpenTakes } from './takeRows';
import { RowToggle, rowShows } from './rowToggle';
import { AtPlayhead, Ruler } from './ruler';
import { sampleMenu } from '../samples/sampleMenu';
import { SectionRow } from './sectionRow';
import { useFollowPlayhead, useZoomSteps } from './scrolling';
import { useTellWindow } from './timelineWindow';
import { useDraft, type SongEdits } from './songEdits';
import { SwingSelect } from './swingSelect';
import type { FrozenView } from '../useFrozenTracks';
import { TrackHeader, type TrackActions } from './trackHeader';
import { trackClipboard } from './trackClipboard';
import { trackKey } from './trackKeys';
import { GroupClips, joinText, tracksInSight, useGroupFolds } from './groupView';
import { TrackRow } from './trackRow';
import { TempoMenu } from './tempoMarks';
import { useClips, type TimelineView } from './useClips';
import { LaunchBar, sectionsToScenes } from '../launch/launchBar';
import { LaunchButton } from '../launch/launchButton';
import { SceneHeads } from '../launch/sceneHeads';
import { SlotMenu } from '../launch/slotMenu';
import { BACKS, CELL, SlotRow } from '../launch/slotRow';
import { useLaunchState } from '../launch/useLaunch';
import { useSlots } from '../launch/useSlots';
import { useFades } from './useFades';
import { headLayout } from './headLayout';
import { useMouseLane } from './useMouseLane';
import { useTrackLoads } from './useTrackLoads';
import { useKeptScroll } from '../viewMemory';

/** How far the middle of a dragged track is below the last of its group when it leaves it, in its own height: there it rests at a half. */
const OUT_OF_GROUP = 0.8;

/** What there is to paste, if anything. */
const copiedKind = () => trackClipboard.read()?.kind;

/** The own value of the knob that a line moves. */
const ownValue = (s: Song, t: Track, l: TrackLine) => (isMixPlace(l) ? mixValue(s, t.id, l) : flatten(t.instrument).modules.find(m => m.id === l.module)?.params[l.param]) ?? l.pd.def;

/** The colour of the master volume's line. */
const MASTER_COLOR = 'var(--cream)';
/** A row of the master volume's line has no track to show. */
const noTrack = () => {};

/** What the app does for the heads of the tracks; the rest is done here. */
export type GivenTrackActions = Omit<TrackActions, 'onBounce'>;

/** The tracks and their timeline. armed: the track that is recorded; open: the clip whose notes are shown, which onOpen chooses. onAdd adds a track with an instrument, or an empty rack for null. */
export function TrackList({ engine, frozen, song, shownId, armed, newSlot, onLaunch, open, edits, actions: given, songActions, onOpen, onAdd, onSamples, onSampleInfo, onAnalyse, lines, flash }: {
  engine: Engine; song: Song; shownId: string; armed: string | null; open: string | null; edits: SongEdits; actions: GivenTrackActions; songActions: SongActions;
  onOpen(clipId: string): void;
  /** A press on a place of the grid of clips to launch, and where a clip is being recorded there. */
  onLaunch(trackId: string, sceneId: string): void;
  newSlot: { trackId: string; sceneId: string } | null;
  onAdd: LoadInstrument;
  /** Opens the samples window, at a sample if one is given. */
  onSamples(id?: string): void;
  onSampleInfo(id: string): void;
  /** Opens the Analyse window, for a recording, a track or the whole song. */
  onAnalyse(s: AnalyseSubject): void;
  /** The frozen tracks, and which play as recordings now. */
  frozen: FrozenView;
  /** Which tracks show the lines of their knobs. */
  lines: OpenLines;
  /** Says something for a moment. */
  flash(text: string): void;
}) {
  const { transport } = engine;
  const { timelineZoom: zoom, timelineSnap: snap, recordSnap, metronome, showCpu, followPlayhead: follow, view: shownView, mixer, launch, chordRow, sectionRow } = useSettings();
  const { sectionPalette } = useSettings();
  /** Whether the timeline shows, rather than the mixer or the grid of clips to launch. */
  const timeline = !mixer && !launch, state = useLaunchState(engine), scenes = scenesOf(song);
  const grid = gridOf(snap, song), withChords = rowShows(chordRow, !!song.chords), withSections = rowShows(sectionRow, !!song.sections);
  const scrollerRef = useRef<HTMLDivElement>(null), body = useRef<HTMLDivElement>(null);
  const draft = useDraft(song, edits), { shown } = draft, master = masterLine(shown);
  /** The bars as shown: the same object until they change, as the lanes are drawn again with another. */
  const barsShown = useMemo(() => barsOf({ beatsPerBar: shown.beatsPerBar, meters: shown.meters }), [shown.beatsPerBar, shown.meters]);
  /** What clips may follow: the same object until it changes, too. */
  const harmony = useMemo((): Harmony => ({ chords: song.chords, key: song.key, keys: song.keys }), [song.chords, song.key, song.keys]);
  const speed = useMemo(() => ({ bpm: shown.bpm, tempos: shown.tempos }), [shown.bpm, shown.tempos]);
  const ducks = useMemo(() => ducksOf(shown), [shown]);
  const effects = useMemo(() => effectTracks(shown).map(t => ({ id: t.id, name: trackName(t), group: t.group })), [shown]);
  const groups = useMemo(() => groupsOf(shown).map(t => ({ id: t.id, name: trackName(t) })), [shown]);
  const folds = useGroupFolds(), takes = useOpenTakes();
  const loads = useTrackLoads(song, engine.ctx.sampleRate, showCpu && shownView !== 'instrument');
  /** The track being dragged, and where it is held. */
  const [lifted, setLifted] = useState<{ id: string; at: Lift; onto?: string } | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; clipId?: string; trackId?: string; beat?: number } | null>(null);

  /** The tempo whose number is asked for, and where. */
  const [tempo, setTempo] = useState<{ x: number; y: number; beat: number } | null>(null);
  /** The bar whose length is asked for, and where. */
  const [meter, setMeter] = useState<{ x: number; y: number; beat: number } | null>(null);

  /** The bar whose key is asked for, and where; later: a beat further on that the menu offers too. And what is being transposed. */
  const [keyMenu, setKeyMenu] = useState<{ x: number; y: number; beat: number; later?: number } | null>(null), [transposing, setTransposing] = useState<SongPart | null>(null);
  /** Where empty bars are to go, while it is asked how many. */
  const [bars, setBars] = useState<{ x: number; y: number; beat: number } | null>(null);

  /** The sample whose properties are shown. */
  /** Where the box that fits a recording to the tempo is open, and for which clip. */
  const [fitting, setFitting] = useState<{ x: number; y: number; clipId: string } | null>(null);
  /** The clip whose take is being chosen, and where the menu is. */
  const [rounds, setRounds] = useState<{ x: number; y: number; clipId: string } | null>(null);
  /** Where the volume of the selected recordings is asked for, and what it is now, in decibels. */
  const [human, setHuman] = useState<HumanizeAt | null>(null);
  /** What is being turned into recordings. */
  const [bouncing, setBouncing] = useState<BounceWhat | null>(null), endBounce = useCallback(() => setBouncing(null), [setBouncing]);
  const [level, setLevel] = useState<{ x: number; y: number; db: number } | null>(null);

  const [width, setWidth] = useState(0);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(scrollerRef.current!);
    return () => ro.disconnect();
  }, []);
  const { kind: heads, width: head } = headLayout(width), narrow = heads === 'above';
  const beats = timelineBeats(shown, (width - head) / zoom);

  /** Does what deletes a track, and puts the keyboard on the one that takes its place, so that the next press of Delete means that one. */
  const thenNext = (deletes: (id: string) => void, id: string) => {
    const at = rows().findIndex(r => r.dataset.track === id);
    deletes(id);
    requestAnimationFrame(() => {
      const left = rows(), next = left[Math.min(at, left.length - 1)]?.querySelector<HTMLElement>('.trk-grip:not(:disabled),.trk-name');
      next?.focus({ preventScroll: true });
      next?.scrollIntoView({ block: 'nearest' });
    });
  };
  const actions: TrackActions = { ...given, onRemove: id => thenNext(given.onRemove, id), onCut: id => thenNext(given.onCut, id), onBounce: track => setBouncing({ track }) };

  const rows = () => [...body.current!.querySelectorAll<HTMLElement>('[data-track]')];
  /** The rows, from the top: a group folds its tracks away while it is dragged too. */
  const inSight = tracksInSight(shown, id => folds.has(id) || lifted?.id === id), inSightNow = tracksInSight(song, folds.has);
  const view: TimelineView = {
    beatAt: x => (x - body.current!.getBoundingClientRect().left - head) / zoom,
    rowAt: y => {
      const i = rows().findIndex(r => y < r.getBoundingClientRect().bottom);
      return i < 0 ? rows().length - 1 : i;
    },
    get scroller() { return scrollerRef.current; },
    inset: head,
    focus: id => requestAnimationFrame(() => (id ? body.current?.querySelector<HTMLElement>(`[data-clip="${id}"]`) : scrollerRef.current)?.focus({ preventScroll: true })),
  };
  const clips = useClips({ song, rowIds: inSightNow.map(t => t.id), edits, draft, view, grid, playhead: () => transport.position(), flash, onShow: actions.onShow, onOpen,
    // With the notes of one clip on show, choosing another shows its notes
    onClick: id => { if (open) onOpen(id); }, onMenu: (x, y, at) => setMenu({ x, y, ...at }) });
  /** Puts a stored sample on a track, once it is decoded: by then the song may be another than when it was chosen. */
  const placeTake = useLatest((at: DropPlace, take: KeptTake) => {
    if (song.tracks.some(t => t.id === at.trackId)) clips.add(at.trackId, audioClip(song, at.beat, take), `Put the sample ${quoted(sampleName(take.sample) ?? 'Sample')} on a track`);
  });
  /** The menu of samples to put at a place. */
  const samplesFor = (at: DropPlace) => sampleMenu(song, {
    onPick: id => void sampleTake(engine.ctx, id, flash).then(take => { if (take) placeTake.current(at, take); }),
    onFile: () => void chooseFiles({ accept: AUDIO_FILES }).then(([f]) => { if (f) void placeAudioFile(engine.ctx, f, at, edits, flash); }),
    onManage: () => onSamples(),
  });
  const slots = useSlots({ song, shownId, edits, launch: onLaunch, scroller: () => scrollerRef.current, inset: head, flash, onShow: actions.onShow, onOpen, onClick: id => { if (open) onOpen(id); } });
  /** Puts a stored sample into a place of the grid, once it is decoded. */
  const slotTake = useLatest(({ trackId, sceneId }: SlotAt, take: KeptTake) => edits.change(s => putSlot(s, trackId, sceneId, audioClip(s, 0, take)), `Put the sample ${quoted(sampleName(take.sample) ?? 'Sample')} into the grid`));
  const fileInSlot = async (f: File, at: SlotAt) => {
    flash(`Loading ${f.name}…`);
    try {
      const kept = await keepAudioFile(engine.ctx, f);
      slotTake.current(at, kept);
      flash(kept.warning ?? `Put ${f.name} into the grid. If it is a loop, right-click it and choose Fit to the song’s tempo.`);
    } catch (e) { flash(e instanceof Error ? e.message : `${f.name} could not be loaded.`); }
  };
  const samplesForSlot = (at: SlotAt) => sampleMenu(song, {
    onPick: id => void sampleTake(engine.ctx, id, flash).then(take => { if (take) slotTake.current(at, take); }),
    onFile: () => void chooseFiles({ accept: AUDIO_FILES }).then(([f]) => { if (f) void fileInSlot(f, at); }),
    onManage: () => onSamples(),
  });
  /** Puts the selected clips of the grid on the timeline, at the playhead, and shows them there. */
  const slotsOnTimeline = (linked: boolean) => {
    const copied = copyOfSlots(song, slots.selected), first = song.tracks.find(t => Object.values(t.slots ?? {}).some(c => slots.selected.includes(c.id)));
    if (copied?.kind !== 'clips' || !first) return;
    setSettings({ launch: false });
    clips.paste(copied.rows, first.id, snapTo(transport.position(), grid), linked);
  };
  /** The menu of scenes to put the selected clips of the timeline into. */
  const scenesFor = (linked: boolean): MenuChild => ({
    read: () => {
      const rows = copyOfClips(song, clips.selected), first = placedClips(song, clips.selected)[0]?.trackId;
      const put = (sceneId: string, s: Song = song) => {
        if (rows?.kind !== 'clips' || !first) return;
        const { song: next, ids, lost } = pasteSlots(s, rows.rows, first, sceneId, linked);
        if (!ids.length) { flash('There is no room for the clips in the grid.'); return; }
        edits.change(() => next, `${clipsLabel('Put', ids.length)} into the grid`);
        flash(`${ids.length === 1 ? 'The clip is' : `${ids.length} clips are`} in the grid now too: press Launch over the tracks to see ${ids.length === 1 ? 'it' : 'them'}.${lost ? ` ${lost} found no place.` : ''}`);
      };
      return { entries: [
        ...scenes.map(x => ({ key: x.id, label: sceneName(song, x.id), color: sceneColor(song, x, sectionPalette), onSelect: () => put(x.id) })),
        ...(scenes.length < MAX_SCENES ? [{ key: 'new', label: 'A new scene', sep: scenes.length > 0, onSelect: () => { const more = addScene(song); put(scenesOf(more)[scenes.length].id, more); } }] : []),
      ] };
    },
    onChange: () => () => {},
  });
  const fades = useFades({ tempo: speed, edits, draft, view, selected: clips.selected, select: clips.select });
  const lane: LaneHandlers = {
    ...clips, ...fades, onOpen,
    onRounds: (x, y, clipId) => setRounds({ x, y, clipId }),
    onAdd: (trackId, x) => clips.addAt(trackId, view.beatAt(x)),
    onMenu: (e, trackId, clip) => {
      e.preventDefault();
      if (clip && !clips.selected.includes(clip.id)) clips.select([clip.id]);
      setMenu({ x: e.clientX, y: e.clientY, beat: Math.max(0, view.beatAt(e.clientX)), ...(clip ? { clipId: clip.id } : { trackId }) });
    },
  };

  /** A press on a track's grip: the track floats under the pointer, and the others make room for it where it would land. Dropped on another, the two are grouped. */
  const grip = (e: React.PointerEvent, id: string) => {
    if (e.button !== 0 || !e.isPrimary) return;
    // Rows meet by their heads and lanes, however many lines show below them; those of the dragged one fold away meanwhile
    const main = (row: Element) => row.querySelector('.trk-main')!.getBoundingClientRect(), nameOf = (x: string) => quoted(trackName(song.tracks.find(t => t.id === x)!));
    const from = main((e.currentTarget as Element).closest('.trk-row')!);
    let onto: string | undefined;
    const grab = { gx: e.clientX - from.left, gy: e.clientY - from.top };
    pressDrag(e, {
      scroller: scrollerRef.current, upDown: true,
      move: p => {
        const at = { x: p.clientX, y: p.clientY, ...grab };
        setLifted({ id, at, onto });
        const slots = rows(), ids = slots.map(r => r.dataset.track!), others = ids.filter(x => x !== id && groupOf(song, song.tracks.find(t => t.id === x)!)?.id !== id);
        if (others.length < ids.length - 1) return; // its tracks are about to fold away
        const middle = at.y - grab.gy + from.height / 2;
        const { to, onto: row } = landingPlace(slots.map(main), ids.indexOf(id), middle, i => canGroupOnto(song, id, ids[i]));
        onto = row === undefined ? undefined : ids[row];
        setLifted({ id, at, onto });
        // Behind the last of its own group it is still in it, and a bit further down it is out
        const track = song.tracks.find(t => t.id === id)!, last = ids.indexOf(others[to - 1]), held = ids.indexOf(id), slot = slots[held].getBoundingClientRect();
        const end = last < 0 ? -Infinity : slots[last].getBoundingClientRect().bottom - (held < last ? slot.height : 0);
        const out = track.group !== undefined && middle > end + from.height * OUT_OF_GROUP;
        draft.preview(s => placeTrack(s, id, { after: others[to - 1], before: others[to], out }));
      },
      drop: () => {
        setLifted(null);
        if (onto === undefined) { draft.commit(`Moved the track ${nameOf(id)}`); return; }
        const on = onto, target = song.tracks.find(t => t.id === on)!, group = target.isGroup ? target : groupOf(song, target);
        draft.preview(null);
        const did = group ? `Put ${nameOf(id)} into the group ${nameOf(group.id)}` : `Grouped ${nameOf(id)} with ${nameOf(on)}`;
        edits.change(s => groupOnto(s, id, on, getSettings().trackPalette), did);
        flash(`${did}.${group ? '' : ' The volume and effects of the group work on both.'}`);
      },
      cancel: () => { setLifted(null); draft.preview(null); },
    });
  };

  const zoomBy = useZoomSteps(scrollerRef, zoom, head, z => setSettings({ timelineZoom: z }));
  useKeptScroll(scrollerRef, launch ? 'launch' : 'tracks');
  // The grid and the timeline are scrolled sideways each by itself
  const sideways = useRef({ launch, left: 0, other: 0 });
  useLayoutEffect(() => {
    const s = scrollerRef.current!, was = sideways.current;
    if (was.launch !== launch) { sideways.current = { launch, left: 0, other: was.left }; s.scrollLeft = was.other; }
    const keep = () => { if (s.clientWidth) sideways.current.left = s.scrollLeft; };
    s.addEventListener('scroll', keep, { passive: true });
    return () => s.removeEventListener('scroll', keep);
  }, [launch]);
  useFollowPlayhead(scrollerRef, transport, head, () => transport.position() * zoom, follow && !launch);
  useTellWindow(scrollerRef, zoom, width - head, timeline && shownView !== 'instrument');

  // An audio file goes on the track it is dropped on; a MIDI or tracker file opens as a song
  const drop = useFileDrop((f, at) => {
    if (!isAudioFile(f)) { songActions.onMidi(f); return; }
    const track = inSightNow[view.rowAt(at.y)] ?? song.tracks[0];
    if (launch) {
      const scene = document.elementFromPoint(at.x, at.y)?.closest<HTMLElement>('.lg-cell')?.dataset.scene;
      if (scene) void fileInSlot(f, { trackId: track.id, sceneId: scene }); else flash('Drop the file on a place of the grid.');
      return;
    }
    void placeAudioFile(engine.ctx, f, { trackId: track.id, beat: snapDown(Math.max(0, view.beatAt(at.x)), grid) }, edits, flash);
  });
  const span = spanOf(placedClips(song, clips.selected));
  /** Writes the song's chords on a track, as a clip of notes. undefined for a track that cannot play them, as one of drums. */
  const chordWriter = (trackId?: string) => {
    const track = song.tracks.find(t => t.id === trackId);
    return track && canPlayChords(track) ? {
      label: `Write the chords as notes on ${quoted(trackName(track))}${playsSeveral(track.instrument) ? '' : ', which plays one at a time'}`,
      run: () => { const clip = clipOfChords(song); if (clip) clips.add(track.id, clip, `Wrote the chords on ${quoted(trackName(track))}`); },
    } : undefined;
  };
  /** Copies the selected clips, and takes them away for a cut. */
  const copyClips = (cut: boolean) => {
    const n = clips.copy();
    if (cut) clips.remove();
    flash(`${cut ? 'Cut' : 'Copied'} ${n === 1 ? 'the clip' : `${n} clips`}. Paste puts ${n === 1 ? 'it' : 'them'} where the mouse is on a lane, or else at the playhead.`);
  };
  /** Pastes a copied track after a track, or copied clips on it: at a beat, or at the playhead, which then moves past them for the next paste. */
  const paste = (trackId: string, beat?: number, linked = false) => {
    const copied = trackClipboard.read();
    if (!copied) flash('Nothing to paste yet: copy a track or a clip first.');
    else if (copied.kind === 'track') actions.onPaste(trackId);
    else {
      const end = clips.paste(copied.rows, trackId, beat ?? snapTo(transport.position(), grid), linked);
      if (beat === undefined && end !== undefined && !transport.playing) transport.seek(end);
    }
  };
  const mouseLane = useMouseLane();
  /** A paste with the keys: copied clips go where the mouse is, if it is over a lane. */
  const pasteByKey = (trackId: string, linked = false) => {
    const at = copiedKind() === 'clips' ? mouseLane() : undefined;
    if (at) paste(at.trackId, snapDown(Math.max(0, view.beatAt(at.x)), grid), linked); else paste(trackId, undefined, linked);
  };
  /** The links of the selected clips, whose others are marked. */
  const links = [...new Set(placedClips(song, clips.selected).flatMap(p => (p.clip.link ? [p.clip.link] : [])))];
  const key = (e: React.KeyboardEvent) => (launch && slots.key(e)) || trackKey(e, { shownId, clipsSelected: !launch && clips.selected.length > 0, actions, copyClips, paste: pasteByKey }) || (!launch && clips.key(e));
  /** The recording of the clip the menu is for, if it is an audio clip. */
  const menuClip = menu?.clipId ? placedClips(song, [menu.clipId])[0]?.clip : undefined;
  const menuTake = menuClip && isAudioClip(menuClip) ? menuClip.audio : undefined;
  /** Changes the selected recordings, in one undo step; clips of notes stay as they are. */
  const changeTakes = (fn: (c: Clip) => Clip, label: string) =>
    edits.change(s => placedClips(s, clips.selected).reduce((x, p) => (isAudioClip(p.clip) ? putClip(x, p.trackId, fn(p.clip)) : x), s), label);
  const songNow = useLatest(song);
  // Notes just written from a melody are opened once the song here has them
  const written = useRef<string | null>(null);
  useEffect(() => {
    const id = written.current;
    if (!id || !placedClips(song, [id]).length) return;
    written.current = null;
    onOpen(id);
  }, [song, onOpen]);
  const slotLinks = [...new Set(slots.selected.flatMap(id => slotPlace(song, id)?.clip.link ?? []))];
  const pick = (act: string) => {
    if (act === 'edit') onOpen(menu!.clipId!);
    else if (act === 'meter') setMeter({ x: menu!.x, y: menu!.y, beat: menu!.beat! });
    else if (act === 'key') setKeyMenu({ x: menu!.x, y: menu!.y, beat: menu!.beat! });
    else if (act === 'tempo') setTempo({ x: menu!.x, y: menu!.y, beat: snapTo(menu!.beat!, grid) });
    else if (act === 'new') clips.addAt(menu!.trackId!, menu!.beat!);
    else if (act === 'chords') chordWriter(menu!.trackId)?.run();
    else if (act === 'play') transport.seek(menu!.trackId ? menu!.beat! : snapTo(menu!.beat!, grid));
    else if (act === 'insertbars') setBars({ x: menu!.x, y: menu!.y, beat: menu!.beat! });
    else if (act === 'deletebars') deleteLoopBars(song, edits);
    else if (act === 'split') clips.split(splitBeat!);
    else if (act === 'dup' || act === 'duplinked') clips.duplicate(act === 'duplinked');
    else if (act === 'unlink') clips.unlink();
    else if (act === 'selectlinked') clips.selectLinked();
    else if (act === 'copy' || act === 'cut') copyClips(act === 'cut');
    else if (act === 'paste' || act === 'pastelinked') paste(menu!.trackId!, snapDown(menu!.beat!, grid), act === 'pastelinked');
    else if (act === 'repeat') clips.toggleRepeat();
    else if (act === 'loop') edits.change(s => loopSong(s, span!.start, span!.end), 'Looped the song over a clip');
    else if (act === 'remove') clips.remove();
    else if (act === 'louder' || act === 'quieter') changeTakes(c => withGain(c, act === 'louder' ? GAIN_STEP_DB : -GAIN_STEP_DB), `Made ${clips.selected.length === 1 ? 'a recording' : 'recordings'} ${act}`);
    else if (act === 'level') setLevel({ x: menu!.x, y: menu!.y, db: Math.round(gainDb(menuTake!) * 10) / 10 });
    else if (act === 'round') setRounds({ x: menu!.x, y: menu!.y, clipId: menu!.clipId! });
    else if (act === 'fit') setFitting({ x: menu!.x, y: menu!.y, clipId: menu!.clipId! });
    else if (act === 'humanize') setHuman({ x: menu!.x, y: menu!.y, targets: humanTargets(song, clips.selected) });
    else if (act === 'bounce') setBouncing({ clips: placedClips(song, clips.selected).filter(p => !isAudioClip(p.clip)).map(p => p.clip.id) });
    else if (act === 'stack') edits.change(s => stackTakes(s, [menu!.clipId!]), 'Stacked recordings as takes');
    else if (act === 'onetake') changeTakes(withoutSpares, 'Kept only the take that plays');
    else if (act === 'nofades') changeTakes(c => withFades(c, { in: 0, out: 0 }), 'Removed the fades');
    else if (act === 'crossfade') edits.change(s => crossfadeOverlaps(s, clips.selected), 'Crossfaded recordings');
    else if (act === 'whole') changeTakes(c => wholeTake(c, speed), clips.selected.length === 1 ? 'Showed the whole recording' : 'Showed the whole recordings');
    else if (pickFollow(act, clips.selected, edits)) return;
    else if (act === 'analyse') onAnalyse({ sample: menuTake!.sample });
    else if (act === 'melody') void melodyFromTake(engine.ctx, { clipId: menu!.clipId!, sample: menuTake!.sample }, () => songNow.current, edits, flash, id => { written.current = id; });
    else if (act === 'sampleinfo') onSampleInfo(menuTake!.sample);
    else if (act === 'save' && menuTake) void saveTakeFile(engine.ctx, menuTake.sample, flash);
  };
  /** Selects the recordings just made, or shows the track they are on. */
  const bounced = (next: Song) => {
    const had = new Set(song.tracks.flatMap(t => allClips(t).map(c => c.id))), track = addedTrack(song, next);
    const fresh = next.tracks.flatMap(t => allClips(t).map(c => c.id)).filter(id => !had.has(id));
    if (track) actions.onShow(track.id); else if (launch) slots.select(fresh); else clips.select(fresh);
  };
  /** Where the clip the menu is for would be split: near where the menu was opened. */
  const splitBeat = menuClip && menu?.beat !== undefined ? splitPlace([menuClip], menu.beat, grid) : undefined;
  /** The track of the clip whose take is being chosen. */
  const roundsOn = (rounds && placedClips(song, [rounds.clipId])[0]?.trackId) ?? '';
  const loudness = useCallback((id: string) => engine.loudness(id), [engine]);

  return (
    <section className={'trk-pane' + (narrow ? ' narrow' : heads === 'compact' ? ' compact' : '') + (drop.over ? ' midi-drop' : '')} aria-label="Tracks" {...drop.on} onKeyDown={e => { if (!mixer && key(e)) e.preventDefault(); }}>
      <Toolbar id="tracks" className="viewbar" nodes={{
        menu: <SongMenu song={song} actions={songActions} />,
        metronome: (
          <button className={'tl-metro' + (metronome ? ' on' : '')} aria-pressed={metronome} onClick={() => setSettings({ metronome: !metronome })}
            title="Metronome: counts one bar in before a recording, and clicks on every beat of it"><i className="swled" />Metronome</button>
        ),
        launch: <LaunchButton engine={engine} />,
        autoscroll: timeline && (
          <button className={'tl-metro' + (follow ? ' on' : '')} aria-pressed={follow} onClick={() => setSettings({ followPlayhead: !follow })}
            title={follow ? 'Auto-scroll: while the song plays, the timeline scrolls along with the playhead. Click to scroll freely.' : 'Auto-scroll is off: the timeline stays where you scroll it. Click to go to the playhead, and keep it in view while the song plays.'}><i className="swled" />Auto-scroll</button>
        ),
        bar: (
          <label className="tl-snap" title={`The length of a bar of the song${song.meters ? ' at its start. It changes later: the marks on the ruler show where' : '. To change it from some bar on, right-click that bar on the ruler'}. The notes stay where they are; the bar lines move.`}>Bar
            <select value={song.beatsPerBar} onChange={e => { const beatsPerBar = Number(e.target.value); edits.change(s => putMeter(s, 0, beatsPerBar), `Set the bar to ${meterName(beatsPerBar)}`); }}>
              {barLengths(song.beatsPerBar).map(b => <option key={b} value={b}>{meterName(b)}</option>)}
            </select>
          </label>
        ),
        swing: <SwingSelect song={song} edits={edits} />,
        key: <KeyButton song={song} open={!!keyMenu} onOpen={(x, y) => setKeyMenu({ x, y, beat: 0, later: transport.position() })} />,
        sections: timeline && (
          <RowToggle row="sectionRow" name="Sections" shown={withSections} about={{
              shown: 'the row over the tracks holds the parts of the song. Click a bar there to start one.', hidden: `show a row for the parts of the song, such as verse and chorus${song.sections ? '. This song has some' : ''}` }} />
        ),
        chords: timeline && (
          <RowToggle row="chordRow" name="Chords" shown={withChords} about={{
              shown: 'the row over the tracks holds the chords of the song. Click a bar there to put one.', hidden: `show a row for the chords of the song over the tracks${song.chords ? '. This song has some' : ''}` }} />
        ),
        quantize: (
          <label className="tl-snap" title="Moves the starts of the notes you record to this grid. Off keeps them as you played them.">Quantize
            <select value={recordSnap} onChange={e => setSettings({ recordSnap: e.target.value as Snap })}>
              {SNAPS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
        ),
        snap: timeline && (
          <label className="tl-snap" title="What clips and the playhead snap to. Hold Alt while dragging to place them freely.">Snap
            <select value={snap} onChange={e => setSettings({ timelineSnap: e.target.value as Snap })}>
              {SNAPS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
        ),
        zoom: timeline && (
          <span className="tgroup">
            <button className="icon" aria-label="Zoom the timeline out" title="Zoom the timeline out (Ctrl + mouse wheel)" disabled={zoom <= ZOOMS[0]} onClick={() => zoomBy(-1)}>−</button>
            <button className="icon" aria-label="Zoom the timeline in" title="Zoom the timeline in (Ctrl + mouse wheel)" disabled={zoom >= ZOOMS[ZOOMS.length - 1]} onClick={() => zoomBy(1)}>+</button>
          </span>
        ),
      }} />
      {launch && !mixer && <LaunchBar engine={engine} song={song} edits={edits} flash={flash} />}
      <WithPalette palette={<InstrumentPalette inSong={song.tracks.map(t => instrumentName(t.instrument)).join('\n')} onAdd={onAdd} />}>
      {mixer && <Mixer engine={engine} song={shown} shownId={shownId} effects={effects} ducks={ducks} folds={folds} lines={lines} edits={edits} actions={actions} live={shownView !== 'instrument'} />}
      <div className="tl-scroll" ref={scrollerRef} tabIndex={-1} hidden={mixer}>
        <div className={'tl-body' + (launch ? ' lg-body' : (shown.tempos ? ' with-tempos' : '') + (shown.meters ? ' with-meters' : '') + (shown.keys ? ' with-keys' : '') + (withChords ? ' with-chords' : '') + (withSections ? ' with-sections' : ''))} ref={body} style={{
          width: launch ? Math.max(width, head + BACKS + (scenes.length + 1) * CELL) : head + beats * zoom, '--head': `${narrow ? width : head}px`, 
          '--lines-ruler': barLines(barsShown, { until: beats, zoom }, 'var(--groove)', b => b), '--lines-bar': barLines(barsShown, { until: beats, zoom }, 'var(--edge)', b => b),
          '--lines-beat': zoom < 8 ? 'none' : barLines(barsShown, { until: beats, zoom }, 'var(--grid-beat)', beatLine),
        } as React.CSSProperties}>
          {launch ? <SceneHeads song={song} engine={engine} state={state} edits={edits} draft={draft} scroller={() => scrollerRef.current} inset={head} /> : <Ruler beats={beats} zoom={zoom} song={shown} grid={grid} transport={transport} view={view} draft={draft} edits={edits}
            sections={withSections && <SectionRow song={song} engine={engine} edits={edits} view={view} draft={draft} zoom={zoom} flash={flash} />}
            chords={withChords && <ChordRow song={song} engine={engine} shownId={shownId} zoom={zoom} grid={grid} view={view} draft={draft} edits={edits} write={chordWriter(shownId)} />}
            onMenu={(e, beat) => setMenu({ x: e.clientX, y: e.clientY, beat })} onTempo={(x, y, beat) => setTempo({ x, y, beat })} onMeter={(x, y, beat) => setMeter({ x, y, beat })} onKey={(x, y, beat) => setKeyMenu({ x, y, beat })} />}
          <ul className="trk-list">
            {inSight.map(t => {
              const own = linesOfTrack(t), isOpen = lines.tracks.has(t.id), members = t.isGroup ? membersOf(shown, t.id) : [];
              return (
              <TrackRow key={t.id} track={t} group={groupOf(shown, t)} shown={t.id === shownId} lift={lifted?.id === t.id ? lifted.at : null}
                onto={lifted?.onto === t.id} joins={lifted?.id === t.id && lifted.onto ? joinText(song, lifted.onto) : undefined}
                takes={!launch && takes.has(t.id) && lifted?.id !== t.id && mostTakes(t) > 1 && <TakeRows track={t} zoom={zoom} grid={grid} bars={barsShown} tempo={speed} view={view} draft={draft} edits={edits} onClose={() => takes.toggle(t.id)} />}
                lines={!launch && isOpen && lifted?.id !== t.id && own.map(l => (
                  <LineRow key={knobKey(l)} trackId={t.id} line={l} own={ownValue(shown, t, l)} song={song}
                    folded={lines.folded(t.id, knobKey(l))} onFold={(on, all) => lines.fold(t.id, all ? own.map(knobKey) : [knobKey(l)], on)} beats={beats} zoom={zoom} grid={grid} transport={transport} view={view} draft={draft} edits={edits}
                    look={lines.at?.trackId === t.id && lines.at.knob === knobKey(l) ? lines.at : null} onShow={actions.onShow} flash={flash} />
                ))}>
                <TrackHeader track={t} engine={engine} ducks={ducks} frozen={frozen} lineActions={lines} effects={effects} shown={t.id === shownId} armed={t.id === armed} count={song.tracks.length}
                  group={{ all: groups, folds, members: members.length, step: by => (stepTrack(song, t.id, by, folds.has) === song ? null : s => stepTrack(s, t.id, by, folds.has)) }} load={loads.get(t.id)} lines={{ count: own.length, open: isOpen, toggle: () => lines.toggle(t.id) }} loudness={shownView === 'instrument' ? null : loudness} edits={edits} actions={actions} onGrip={e => grip(e, t.id)} />
                {launch ? <SlotRow track={t} song={shown} tempo={speed} name={trackName(t)} state={state} engine={engine} selected={slots.selected} links={slotLinks} armed={t.id === armed && !t.off} recording={newSlot?.trackId === t.id ? newSlot.sceneId : undefined}
                  over={slots.over?.trackId === t.id ? slots.over.sceneId : undefined} open={open} on={slots.on} />
                : <Lane track={t} harmony={harmony} name={trackName(t)} zoom={zoom} bars={barsShown} tempo={speed} selected={clips.selected} links={links} open={open} on={lane}
                  hint={t.isGroup ? (members.length ? undefined : 'An empty group: drag tracks under it by their ⠿, or choose “Put into” in their ⋯ menus.') : isEffectTrack(t) ? 'An effect track: other tracks send it some of their sound with their → sliders.' : clips.isEmpty && t.id === shownId ? 'Drag here to draw a clip, or double-click. On a touch screen, hold.' : undefined}>{members.length > 0 && <GroupClips tracks={members} zoom={zoom} />}</Lane>}
              </TrackRow>
              );
            })}
          </ul>
          {launch && !scenes.length && (
            <div className="lg-empty">
              <p>A <b>scene</b> is a column of clips that start together, such as a verse or a break. Press one while the song plays, and it goes round until you press another.</p>
              <p>{song.sections && <button onClick={() => sectionsToScenes(song, edits, flash)}>Make scenes from the sections</button>}
                <button onClick={() => edits.change(s => addScene(s), 'Added a scene')}>Start with an empty scene</button></p>
            </div>
          )}
          {!launch && master && (
            <div className="trk-row ln-master" style={{ '--trk': MASTER_COLOR } as React.CSSProperties}>
              <LineRow trackId="" line={master} own={masterVol(shown)} song={song}
                folded={lines.folded('', knobKey(master))} onFold={on => lines.fold('', [knobKey(master)], on)} beats={beats} zoom={zoom} grid={grid} transport={transport} view={view} draft={draft} edits={edits}
                look={lines.at?.trackId === '' && lines.at.knob === knobKey(master) ? lines.at : null} onShow={noTrack} flash={flash} />
            </div>
          )}
          {!launch && <AtPlayhead transport={transport} zoom={zoom} left={head} className="tl-head" />}
        </div>
      </div>
      </WithPalette>
      {menu && (menu.clipId
        ? <ModuleMenu x={menu.x} y={menu.y} title={clips.selected.length > 1 ? `${clips.selected.length} clips` : menuTake ? `Recording, ${dbText(menuTake.gain ?? 1)} dB` : 'Clip'} onClose={() => setMenu(null)} onPick={pick}
          items={clipItems({ take: menuTake, repeats: clips.repeats, crossfades: overlapWays(song, clips.selected).crossfade, stacks: canStack(song, [menu.clipId]),
            splitAt: splitBeat === undefined ? undefined : barBeat(splitBeat, song), follow: followItems(song, clips.selected), notes: humanTargets(song, clips.selected).length > 0, linked: links.length > 0, grid: scenesFor })} />
        : <ModuleMenu x={menu.x} y={menu.y} title="Timeline" onClose={() => setMenu(null)} onPick={pick}
          items={[...(menu.trackId ? [{ act: 'new', label: 'New clip here', keys: 'Double-click' },
            { act: 'sample', label: `Add a sample at ${barBeat(snapDown(menu.beat ?? 0, grid), song)}`, child: samplesFor({ trackId: menu.trackId, beat: snapDown(menu.beat ?? 0, grid) }) },
            ...(song.chords ? [{ act: 'chords', label: 'Write the chords as notes', disabled: !chordWriter(menu.trackId) }] : []),
            { act: 'paste', label: copiedKind() === 'track' ? 'Paste track below' : 'Paste clips here', disabled: !copiedKind(), sep: true },
            ...(copiedKind() === 'clips' ? [{ act: 'pastelinked', label: 'Paste linked clips here', keys: 'Ctrl+Shift+V', tip: LINKED_TIP }] : [])] : []),
            { act: 'play', label: 'Move the playhead here', sep: !!menu.trackId }, { act: 'tempo', label: 'Change the tempo here…' },
            { act: 'meter', label: `Change the bar length from bar ${barNumber(song, barAt(song, menu.beat ?? 0).start)} on…`, tip: 'For a bar of 2/4 in a song of 4/4, or a part in three. The notes stay where they are.' },
            { act: 'key', label: `Change the key from bar ${barNumber(song, barAt(song, menu.beat ?? 0).start)} on…`, tip: 'For a part of the song in another key. The notes stay as they are, unless you transpose them.' }, ...barItems(song, menu.beat ?? 0)]} />)}
      <SlotMenu slots={slots} song={song} state={state} edits={edits} samples={samplesForSlot} onTimeline={slotsOnTimeline} onOpen={onOpen} onSampleInfo={onSampleInfo} onBounce={ids => setBouncing({ clips: ids })} />
      {bouncing && <BounceDialog engine={engine} song={song} what={bouncing} edits={edits} flash={flash} onDone={bounced} onClose={endBounce} />}
      {clips.asking && <OverlapDialog under={clips.asking.under} ways={clips.asking.ways} onChoose={clips.settle} />}
      {bars && <InsertBarsMenu {...bars} song={song} edits={edits} flash={flash} onClose={() => setBars(null)} />}
      {fitting && <FitMenu {...fitting} song={song} selected={clips.selected} edits={edits} onClose={() => setFitting(null)} />}
      {rounds && <RoundsMenu {...rounds} song={song} selected={clips.selected} edits={edits} open={takes.has(roundsOn)} onRows={() => takes.toggle(roundsOn)} onClose={() => setRounds(null)} />}
      {level && <NumberMenu x={level.x} y={level.y} title="Volume of the recording" unit="dB (0 as it was recorded)" act="Set it" value={level.db} min={MIN_GAIN_DB} max={MAX_GAIN_DB} step={0.5}
        onNumber={db => changeTakes(c => withGainDb(c, db), clips.selected.length === 1 ? 'Set the volume of a recording' : 'Set the volume of recordings')} onClose={() => setLevel(null)} />}
      {human && <HumanizeMenu {...human} edits={edits} onClose={() => setHuman(null)} />}
      {tempo && <TempoMenu key={tempo.beat} {...tempo} song={song} edits={edits} onClose={() => setTempo(null)} />}
      {meter && <MeterMenu key={`at ${meter.beat}`} {...meter} song={song} edits={edits} onClose={() => setMeter(null)} />}
      {keyMenu && <KeyMenu key={`key at ${keyMenu.beat}`} {...keyMenu} song={song} edits={edits} onClose={() => setKeyMenu(null)} onTranspose={setTransposing} onChangeAt={beat => setKeyMenu({ x: keyMenu.x, y: keyMenu.y, beat })} />}
      {transposing && <TransposeDialog {...transposing} song={song} edits={edits} onClose={() => setTransposing(null)} />}
    </section>
  );
}
