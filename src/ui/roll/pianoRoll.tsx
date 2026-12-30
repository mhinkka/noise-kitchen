// The piano roll: the notes of one clip, drawn on a grid of time and pitch. It covers the instrument while a clip is
// open. This file lays it out; useNotes.ts holds what is done to the notes, and core/notes.ts the rules.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Engine } from '../../audio/Engine';
import { TrackPlayer } from '../../audio/trackPlayer';
import { barAt, barsBetween } from '../../core/bars';
import { STAMPS, type Stamp } from '../../core/chordStamp';
import { hitLength } from '../../core/drumHits';
import { isBlackKey, isPlayed, playedBeats, replaceNotes, rollRange, setVelocity, velocityOf } from '../../core/notes';
import { LANE_KINDS, LANES } from '../../core/lanes';
import { beatsAt, rangeOfNotes, type BeatRange } from '../../core/passage';
import { RollRows } from '../../core/rollRows';
import { inKey, keyAt, keyName, keysWithin, pitchName, type SongKey } from '../../core/scales';
import { settled } from '../../core/chordFollow';
import { harmonyOf, playsDrums } from '../../core/songPlayback';
import { type Clip, type Note, type Song } from '../../core/song';
import { stretchOf } from '../../core/songStatus';
import { barBeat } from '../../core/songTime';
import { barStep, beatInClip, beatLine, gridOf, gridStep, placedClips, snapDown, SNAPS, stepAt, ZOOMS, type Snap } from '../../core/timeline';
import { holdKey } from '../appClipboard';
import { useRaf } from '../hooks';
import { ModuleMenu } from '../moduleMenu';
import { usePadNames, usePads } from '../usePads';
import { HumanizeMenu, type HumanizeAt } from '../humanizeMenu';
import { humanTargets } from '../../core/humanize';
import { FollowNote } from './followNote';
import { LinkNote } from './linkNote';
import { SelectNotesButton, useTouchThere } from '../selectMore';
import { setSettings, useSettings } from '../settings';
import { keysIn } from '../shortcuts';
import { useKeptScroll } from '../viewMemory';
import { barLines } from '../tracks/barLines';
import { useFollowPlayhead, useZoomSteps } from '../tracks/scrolling';
import { useDraft, type SongEdits } from '../tracks/songEdits';
import { SoloToggle } from '../tracks/trackMix';
import { partSelected, useTellSelected } from '../tracks/selectedStretch';
import { CursorLine, useCursorFollowed, useTellCursor, type CursorAt } from '../tracks/timelineCursor';
import type { Recording } from '../useRecording';
import { LaneStrip } from './laneStrip';
import { CloseEditor } from '../passage/closeEditor';
import { EditorTitle } from '../passage/editorTitle';
import { PassageBar } from '../passage/passageBar';
import { LaunchClipButton, useLaunchedClip } from '../launch/launchedClip';
import { Toolbar } from '../toolbar';
import { RollKeys } from './rollKeys';
import { ClearKnob, KnobOptions, KnobStrip, useKnobLanes } from './knobStrip';
import { PassageRuler } from '../passage/passageRuler';
import { usePlayedInSight } from './playedInSight';
import { RollTakes, RollTakesButton, useRollTakes } from './rollTakes';
import { DrumNamesContext, useKitOf } from '../kit/drumNames';
import { changeOnTrack, drumRowEdits } from './drumChoices';
import { DrumPicker, DrumsButton } from './drumPicker';
import { HiddenDrumsLine } from './hiddenDrums';
import { useDrumRows } from './useDrumRows';
import { usePassage } from '../passage/usePassage';
import { useNotes, type RollView } from './useNotes';
import { notesCopied, useNoteClipboard } from './useNoteClipboard';
import { rangeDrag } from './rangeDrag';
import { useRangeMenu } from './useRangeMenu';
import { useStepInput, useStepPlace } from './useStepInput';
import { VelocityStrip } from './velocityStrip';
import { notesLabel } from '../../core/undoLabels';

/** The width of the keys, and the height of a row for a mouse and for fingers, in pixels. The names of drums need more of both. */
const PIANO = { keys: 52, row: 14, touchRow: 22 }, DRUMS = { keys: 118, row: 22, touchRow: 30 };
/** MIDI note number of C4, around which an empty clip opens. */
const C4 = 60;
/** Whether a line under a pitch is to stand out, and the pitch to be named: the root of the key, or C without one. */
const isBase = (pitch: number, key?: SongKey) => pitch % 12 === (key?.root ?? 0);
/** The rows of the top octave as a background, which repeats: black keys darker, or with a key all notes outside it, and a clearer line under each C or root. */
const rowsOf = (key?: SongKey) => `linear-gradient(${RollRows.every.pitches.slice(0, 12).map((p, i) => {
  const at = (px = 0) => `calc(${i + 1}*var(--row) - ${px}px)`;
  return `${key ? (inKey(key, p) ? 'var(--row-in)' : 'var(--row-out)') : isBlackKey(p) ? 'var(--row-black)' : 'var(--row-white)'} calc(${i}*var(--row)) ${at(1)},${isBase(p, key) ? (key ? 'var(--row-root)' : 'var(--groove)') : 'var(--grid-beat)'} ${at(1)} ${at()}`;
}).join(',')})`;
/** The rows of drums as a background: all alike. */
const DRUM_ROWS = 'linear-gradient(var(--row-white) calc(var(--row) - 1px),var(--gap) 0)';

/** The notes of a clip, for editing. edits: the song's; recording: records into it; onOpen: shows another clip; onClose: shows what was there before it. */
export function PianoRoll({ engine, song, clipId, edits, grid: inGrid, recording, flash, onOpen, onClose }: {
  engine: Engine; song: Song; clipId: string; edits: SongEdits; recording: Recording; flash(text: string): void; onOpen(clipId: string): void; onClose(): void;
  /** For a clip of the grid to launch, which `song` holds alone (ui/launch/slotEdits.ts): the song it is really in, and what launches it. */
  grid?: { song: Song; edits: SongEdits; launch(trackId: string, sceneId: string): void };
}) {
  const { transport } = engine;
  const { rollZoom: zoom, rollSnap: snap, rollLane: lane, rollScale, rollDrums, rollStamp, followPlayhead } = useSettings();
  const grid = gridOf(snap, song);
  const draft = useDraft(song, edits);
  const { trackId, clip: written } = placedClips(song, [clipId])[0];
  const track = song.tracks.find(t => t.id === trackId)!;
  // A clip that follows the chords is shown as it is heard, and edited so: the first change writes that down (see replaceNotes)
  const { chords, key: firstKey, keys } = song, harmony = useMemo(() => harmonyOf({ chords, key: firstKey, keys }, track), [chords, firstKey, keys, track]);
  const clip = settled(written, harmony), shown: Clip = settled(placedClips(draft.shown, [clipId])[0]?.clip ?? written, harmony);
  // Drums have no key: their rows are drums. The names at the left are those of the first key in the clip
  const drums = useMemo(() => playsDrums(track.instrument), [track.instrument]);
  const keyOver = (beat: number) => (drums ? undefined : keyAt(song, clip.start + beat));
  const keySpans = useMemo(() => keysWithin({ key: firstKey, keys }, clip.start, clip.start + playedBeats(shown)), [firstKey, keys, clip.start, shown]);
  const inKeys = drums ? [] : keySpans.flatMap(k => (k.key ? [k.key] : [])), key: SongKey | undefined = inKeys[0], keyText = key && (inKeys.length > 1 ? 'the key of each place' : keyName(key));
  const kit = useKitOf(track.instrument), nameOfDrum = kit.name;
  const drumView = drums && rollDrums, nameOf = (n: Note) => (drums ? nameOfDrum(n.pitch) : pitchName(n.pitch, keyOver(n.start)));
  const stamp: Stamp = drums || (rollStamp === 'key' && !key) ? 'off' : rollStamp;
  // Hits recorded while the drum editor is open go into its cells
  const { snapToCells } = recording, cells = drumView ? snap : undefined;
  useEffect(() => { snapToCells(cells); return () => snapToCells(undefined); }, [snapToCells, cells]);
  const drumRows = useDrumRows(engine, track, clip, drumView), { rows } = drumRows;
  /** The notes drawn: those of a drum without a row are not. */
  const seen = useMemo(() => shown.notes.filter(n => rows.has(n.pitch)), [shown, rows]);
  const [drumsAt, setDrumsAt] = useState<{ x: number; y: number; padOf?: number } | null>(null);
  const layout = track.instrument.drums, padsNow = usePads(layout), padNames = usePadNames(padsNow, layout, rows.pitches);
  const [drumMenu, setDrumMenu] = useState<{ x: number; y: number; drum: number } | null>(null);
  const size = drumView ? DRUMS : PIANO, KEYS = size.keys;
  const scroller = useRef<HTMLDivElement>(null), area = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; /** The beat of the clip it was opened at. */ beat: number } | null>(null);
  const [human, setHuman] = useState<HumanizeAt | null>(null);
  const [coarse] = useState(() => matchMedia('(pointer:coarse)').matches), row = coarse ? size.touchRow : size.row;

  // Notes sound while they are pressed
  const [preview] = useState(() => new TrackPlayer(engine, 'preview'));
  useEffect(() => () => preview.allOff(), [preview]);
  const hear = (ns: readonly Pick<Note, 'pitch' | 'vel'>[]) => { preview.allOff(); for (const n of ns) preview.on(trackId, n.pitch, n.vel); };

  const [width, setWidth] = useState(0);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(scroller.current!);
    return () => ro.disconnect();
  }, []);
  // With the takes under them, all that they reach over shows: what plays there may be in clips of its own, once parts were picked
  const takes = useRollTakes({ song, edits, track: draft.shown.tracks.find(t => t.id === trackId) ?? track, clip: shown, alone: !!inGrid, harmony });
  const notesRange = rollRange(shown, barAt(song, clip.start + playedBeats(shown)).length), range = { from: Math.min(notesRange.from, Math.floor(takes.from)), to: Math.max(notesRange.to, takes.to) }, { from } = range;
  // A knob's line goes on through the repeats of a clip, so all of the clip shows with one
  const knobs = useKnobLanes(draft.shown, trackId, !!inGrid), knob = knobs.shown;
  const beats = Math.max(range.to - from, knob ? clip.length - from : 0, (width - KEYS) / zoom), end = playedBeats(shown);

  const view: RollView = {
    beatAt: x => (x - area.current!.getBoundingClientRect().left) / zoom + from,
    pitchAt: y => rows.pitchAt((y - area.current!.getBoundingClientRect().top) / row),
    get scroller() { return scroller.current; },
    inset: KEYS,
  };
  const steps = useStepPlace(clip, grid), touchThere = useTouchThere();
  const notes = useNotes({ clip, shown, edits, draft, view, grid, scale: rollScale && key ? keyOver : undefined, drums: drumView ? rows : undefined, stamp, songKey: keyOver, hear,
    onPlace: steps.on ? steps.place : undefined, onMenu: (x, y, onNote) => openMenu(x, y, onNote ? 'note' : 'grid'), onClose });
  const { selected } = notes;
  const stepping = useStepInput(engine, trackId, clip, steps, notes);
  const passage = usePassage(engine, song, edits, clip, recording, { apart: !!inGrid }), { range: chosen } = passage;
  const launched = useLaunchedClip(engine, inGrid?.song ?? song, clipId, inGrid?.launch);
  const place = chosen && beatsAt(song, clip, chosen);
  // For the status bar: what is being drawn, a box or beats, then the notes selected, or else the beats chosen
  const inSongAt = (from: number, to: number) => ({ from: Math.max(0, clip.start + from), to: Math.max(0, clip.start + to) });
  const { box } = notes, beatsChosen = chosen && inSongAt(chosen.from, chosen.to);
  useTellSelected(partSelected, inGrid ? null : box ? inSongAt(box.a, box.b) : passage.drawing ? beatsChosen : stretchOf(selected, clip.start) ?? beatsChosen);
  const clipboard = useNoteClipboard({ engine, song, clip, range: chosen, notes, grid, overNotes: () => !!area.current?.matches(':hover') });
  const rangeMenu = useRangeMenu({ range: chosen, clipboard, select: notes.select, title: place ?? '', onRemove: passage.removeLoop });
  /** The line of the grid at or before a beat of the clip. */
  const atStep = (beat: number) => Math.max(0, snapDown(clip.start + beat, grid) - clip.start);
  /** Opens the menu of the chosen beats on them, on the bar numbers or an empty place among the notes, and that of the notes elsewhere. */
  const openMenu = (x: number, y: number, on: 'ruler' | 'note' | 'grid') => {
    const beat = view.beatAt(x);
    if (on !== 'note' && chosen && beat >= chosen.from && beat < chosen.to) rangeMenu.open({ x, y, beat: on === 'grid' ? atStep(beat) : undefined }); else setMenu({ x, y, beat });
  };
  /** Chooses the beats of the selected notes to play and record, or the whole clip without any. */
  const chooseNotes = () => passage.choose(rangeOfNotes(clip, selected, grid) ?? { from: 0, to: end });
  /** Chooses beats on the bar numbers. Notes selected before are let go, so that Ctrl+C means those in the beats. */
  const chooseBeats = (to: BeatRange) => { passage.choose(to); notes.select([]); };
  /** Selects the notes in the chosen beats, or lets go of them if all are selected. Those selected elsewhere stay so. */
  const toggleRange = () => {
    const own = clipboard.inRange, others = selected.filter(n => !own.includes(n));
    notes.select(own.every(n => selected.includes(n)) ? others : [...others, ...own]);
  };
  const onKey = (e: React.KeyboardEvent) => {
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target as HTMLElement).closest('input,select,textarea,button,[role=menu]');
    if (plain && e.shiftKey && e.code === 'Space') { if (!e.repeat) (inGrid ? launched.toggle : passage.play)(); return true; }
    if (plain && !inGrid && !e.shiftKey && e.key.toLowerCase() === 'r') { chooseNotes(); return true; }
    return stepping.key(e) || clipboard.key(e) || notes.key(e);
  };

  // Opens around its notes, or around middle C, at the start of the clip
  const opened = useRef<RollRows | null>(null);
  useLayoutEffect(() => {
    const s = scroller.current!, was = opened.current;
    if (was === rows) return;
    opened.current = rows;
    // Goes there again only in the other view. With other drums shown, those in sight stay
    if (was && drumView && was !== RollRows.every) { s.scrollTop = rows.keepTop(was, s.scrollTop, row); return; }
    const pitches = clip.notes.map(n => n.pitch).sort((a, b) => a - b), middle = pitches[pitches.length >> 1] ?? (drumView ? rows.pitches[rows.pitches.length >> 1] : C4);
    s.scrollTop = (rows.rowOf(middle) + 0.5) * row - s.clientHeight / 2;
    if (was) return;
    s.scrollLeft = -from * zoom;
    s.focus({ preventScroll: true });
  }, [clip, row, from, zoom, rows, drumView]);
  // What is in sight stays there as earlier beats come in under it, or go
  const began = useRef(from);
  useLayoutEffect(() => {
    if (began.current !== from) scroller.current!.scrollLeft += (began.current - from) * zoom;
    began.current = from;
  }, [from, zoom]);
  useKeptScroll(scroller, drumView ? 'drums' : 'notes', clipId);
  usePlayedInSight(scroller, area, { rows, held: drumRows.held, row, drumView, notes: clip.notes, writing: recording.recording || steps.on });
  // The place of step input stays in sight as it moves on
  const { on: stepOn, at: stepPlace } = steps;
  useEffect(() => {
    const s = scroller.current!, x = (stepPlace - from) * zoom;
    if (stepOn && (x < s.scrollLeft || x > s.scrollLeft + s.clientWidth - KEYS - zoom)) s.scrollLeft = x - (s.clientWidth - KEYS) / 3;
  }, [stepOn, stepPlace, from, zoom, KEYS]);

  const zoomBy = useZoomSteps(scroller, zoom, KEYS, z => setSettings({ rollZoom: z }));
  /** Where the playhead is among the clip's notes, in pixels, or null while it is not in the clip. */
  const playheadX = () => {
    const round = inGrid && launched.phase();
    if (inGrid) return round === undefined ? null : (round - from) * zoom;
    const at = transport.position();
    return at < clip.start || at >= clip.start + clip.length ? null : (beatInClip(clip, at) - from) * zoom;
  };
  useFollowPlayhead(scroller, transport, KEYS, playheadX, followPlayhead);
  const head = useRef<HTMLElement>(null), headAt = useRef('');
  useRaf(() => {
    const x = playheadX(), to = x === null ? 'translateX(-9px)' : `translateX(${x.toFixed(1)}px)`;
    if (head.current && headAt.current !== to) head.current.style.transform = headAt.current = to;
  }, true);

  // The line where the mouse is, at the start of the step a note put there would take. The timeline shows it too, and the other way round
  const placeAt = (x: number, free: boolean): CursorAt => {
    const at = clip.start + view.beatAt(x);
    return { trackId, beat: Math.max(0, free ? at : snapDown(Math.max(0, at), grid)), apart: !!inGrid, play: passage.playFrom };
  };
  const cursor = useTellCursor(placeAt);
  /** Where a place in the song is among the clip's notes, in pixels, or null if it is not on show here. */
  const cursorX = (at: CursorAt) => {
    if (!!at.apart !== !!inGrid) return null;
    const x = ((at.trackId === undefined ? beatInClip(clip, at.beat) : at.beat - clip.start) - from) * zoom;
    return x < 0 || x > beats * zoom ? null : x;
  };
  /** The same among the rows of the takes, which have no keys beside them. */
  const takesX = (at: CursorAt) => { const x = cursorX(at); return x === null ? null : KEYS + x; };
  useCursorFollowed(scroller, cursorX, KEYS, !followPlayhead);

  // The lines and numbers are those of the song, which the clip may start between
  const inSong = Math.max(0, clip.start + from), lines = { until: clip.start + from + beats, zoom, left: -(clip.start + from) * zoom };
  const linesOfBars = barLines(song, lines, 'var(--ghost)', bar => bar);
  const barsShown = barsBetween(song, inSong, lines.until), every = barStep(Math.min(...barsShown.map(b => b.length)) * zoom);
  const numbers = barsShown.filter(b => b.index % every === 0 && b.start >= inSong - 1e-6).map(b => ({ bar: b.index + 1, beat: b.start - clip.start }));

  // The rows, shaded by the key: where it changes within the clip, each stretch by its own
  const tile = `calc(${drumView ? 1 : 12}*var(--row))`;
  const painted = drumView || keySpans.length < 2 ? `${drumView ? DRUM_ROWS : rowsOf(key)} 0 0/100% ${tile}` : keySpans.map((k, i) => {
    const left = i ? Math.round((k.from - clip.start - from) * zoom) : 0, right = i < keySpans.length - 1 ? Math.round((k.to - clip.start - from) * zoom) : Math.ceil(beats * zoom);
    return `${rowsOf(drums ? undefined : k.key)} ${left}px 0/${right - left}px ${tile} repeat-y`;
  }).join(',');

  const fresh = useRef(true);
  const setVel = (vel: number) => {
    const next = setVelocity(selected, vel);
    if (fresh.current) { edits.begin(notesLabel('Changed the velocity of', selected.length)); fresh.current = false; }
    edits.set(s => replaceNotes(s, clipId, selected, next));
    notes.select(next);
    notes.rememberVel(vel);
  };
  const again = () => { fresh.current = true; };
  const says = steps.on ? (steps.full ? 'Step: end of the clip' : `Step at ${barBeat(clip.start + steps.at, song)}`) : selected.length === 1 ? `${nameOf(selected[0])} at ${barBeat(clip.start + selected[0].start, song)}`
    : selected.length ? `${selected.length} notes` : '';
  // Stays the same, as the keys are drawn again only when they must
  const openDrumMenu = useCallback((drum: number, x: number, y: number) => setDrumMenu({ drum, x, y }), [setDrumMenu]);
  const drumEdits = drumRowEdits(changeOnTrack(inGrid?.edits ?? edits, trackId), rows.pitches, nameOfDrum);
  /** Opens Humanize at a place, for the selected notes or all. */
  const humanize = (x: number, y: number) => setHuman({ x, y, targets: humanTargets(song, [clipId], selected.length ? selected : notes.seen) });
  const pick = (act: string) => {
    if (act === 'copy') clipboard.copy(selected);
    else if (act === 'cut') clipboard.cut(selected);
    else if (act === 'paste') clipboard.paste(atStep(menu!.beat));
    else if (act === 'dup') notes.duplicate();
    else if (act === 'quantize') notes.quantize();
    else if (act === 'humanize') humanize(menu!.x, menu!.y);
    else if (act === 'key') notes.toKey(keyOver);
    else if (act === 'range') chooseNotes();
    else if (act === 'all') notes.selectAll();
    else if (act === 'remove') notes.remove();
  };

  return (
    <section className="roll" aria-label="Piano roll" style={{ '--trk': track.color, '--row': `${row}px`, '--keys': `${KEYS}px` } as React.CSSProperties}
      onKeyDown={e => { if (onKey(e)) { holdKey(e); e.stopPropagation(); } }}>
      <Toolbar id="roll" guide={drumView ? 'drums' : 'roll'} className="viewbar" nodes={{
        close: <CloseEditor what="the piano roll" onClose={onClose} />,
        clip: <EditorTitle track={track} more={inGrid ? launched.scene : undefined} />,
        play: inGrid ? <LaunchClipButton clip={launched} /> : <PassageBar passage={passage} place={place} />,
        others: !inGrid && <SoloToggle track={track} edits={edits} alone />,
        select: !touchThere && <SelectNotesButton />,
        takes: <RollTakesButton song={song} clip={written} edits={edits} rows={takes} />,
        step: (<span className="tgroup">
          <button className={'tl-metro' + (steps.on ? ' on' : '')} aria-pressed={steps.on} onClick={() => steps.toggle(selected.length ? Math.min(...selected.map(n => n.start)) : chosen && chosen.from < end ? Math.max(0, chosen.from) : 0)}
            title={steps.on ? 'Step: play a note or a chord, and it is written at the bright column, which then moves on. → makes a rest, or a longer note while you hold the keys; ← goes back; Backspace goes back and removes; click the grid to go elsewhere; Esc ends it. Steps are as long as Snap says.'
              : 'Step: write notes one after another, without playing in time, on the computer keyboard, the keys at the left or MIDI. It starts at the selected notes, or at the start of the clip.'}><i className="swled" />Step</button>
          {steps.on && <>
            <button aria-label="A step back" title="Goes a step back (←)" disabled={!steps.at} onClick={stepping.back}>←</button>
            <button title="Leaves a step empty (→), or makes the note a step longer while you hold it" disabled={steps.full} onClick={stepping.rest}>Rest</button>
          </>}
        </span>),
        drums: drums && (
          <button className={'tl-metro' + (rollDrums ? ' on' : '')} aria-pressed={rollDrums} onClick={() => setSettings({ rollDrums: !rollDrums })}
            title={rollDrums ? 'Drum editor: a row for each drum, where a click switches a hit on or off. Click here for the piano keys and the lengths of the notes.' : 'Drum editor: click to show a row for each drum in place of the piano keys'}><i className="swled" />Drum editor</button>
        ),
        stamp: !drums && (
          <label className="tl-snap" title={`What a click writes: one note, or a chord with the note you click as its root. ${key ? `From the key: the chord of ${keyText} on that note.` : 'Choose the key of the song (Key over the tracks) for chords that fit it.'}`}>Chord
            <select value={stamp} onChange={e => setSettings({ rollStamp: e.target.value as Stamp })}>
              {STAMPS.map(s => <option key={s.id} value={s.id} disabled={s.id === 'key' && !key}>{s.label}</option>)}
            </select>
          </label>
        ),
        says: <span className="roll-says" role="status">{says}</span>,
        link: written.link && <LinkNote song={inGrid?.song ?? song} clip={written} edits={inGrid?.edits ?? edits} />,
        follow: written.follow && <FollowNote clip={written} harmony={harmony} edits={edits} />,
        velocity: (
          <label className="roll-vel" title="Velocity: how hard the selected notes are played">Velocity
            <input type="range" min={0.01} max={1} step={0.01} value={velocityOf(selected)} disabled={!selected.length} aria-label="Velocity of the selected notes"
              onPointerDown={again} onFocus={again} onChange={e => setVel(+e.target.value)} />
          </label>
        ),
        lane: (
          <label className="tl-snap" title="What to show and change under the notes: velocity, which is how hard each is played, pitch bend, modulation, volume or pan, or the line of a knob that moves along the song. A dot marks those this clip has.">Lane
            <select value={knobs.value(lane)} onChange={e => { if (!knobs.choose(e.target.value)) setSettings({ rollLane: e.target.value as typeof lane }); }}>
              <option value="off">None{clip.lanes ? ' •' : ''}</option>
              <option value="vel">Velocity</option>
              {LANE_KINDS.map(k => <option key={k} value={k}>{LANES[k].label}{clip.lanes?.[k] ? ' •' : ''}</option>)}
              <KnobOptions of={knobs} song={song} clipIds={[clipId]} />
            </select>
          </label>
        ),
        snap: (
          <label className="tl-snap" title={`What notes snap to${drumView ? ', also the hits you record' : ''}. Hold Alt while dragging to place them freely.`}>Snap
            <select value={snap} onChange={e => setSettings({ rollSnap: e.target.value as Snap })}>
              {SNAPS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
        ),
        scale: key && (
          <button className={'tl-metro' + (rollScale ? ' on' : '')} aria-pressed={rollScale} onClick={() => setSettings({ rollScale: !rollScale })}
            title={rollScale ? `Scale: new and moved notes keep to ${keyText}. Hold Alt while clicking or dragging to place them freely, or click here to switch it off.` : `Scale: click to keep new and moved notes in ${keyText}`}><i className="swled" />Scale</button>
        ),
        quantize: <button disabled={!grid || !notes.seen.length} onClick={notes.quantize} title="Move the starts of the selected notes, or of all, to the grid chosen in Snap (Q)">Quantize</button>,
        humanize: <button disabled={!notes.seen.length} aria-haspopup="dialog" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); humanize(r.left, r.bottom + 4); }}
          title="Humanize: vary when and how hard the selected notes, or all, are played a little, so that they sound less mechanical">Humanize…</button>,
        zoom: (
          <span className="tgroup">
            <button className="icon" aria-label="Zoom the notes out" title={keysIn('Zoom out (Ctrl + mouse wheel)')} disabled={zoom <= ZOOMS[0]} onClick={() => zoomBy(-1)}>−</button>
            <button className="icon" aria-label="Zoom the notes in" title={keysIn('Zoom in (Ctrl + mouse wheel)')} disabled={zoom >= ZOOMS[ZOOMS.length - 1]} onClick={() => zoomBy(1)}>+</button>
          </span>
        ),
      }} />
      <div className="roll-scroll" ref={scroller} tabIndex={0} role="group" onScroll={cursor.scrolled}
        aria-label="Notes. The left and right arrows choose a note. Then the arrows move it, Shift with left and right changes its length, and Delete removes it.">
        <div className="roll-body" {...cursor.body} style={{ width: KEYS + beats * zoom }}>
          <PassageRuler clip={clip} view={view} grid={grid} numbers={numbers} zoom={zoom} left={beat => (beat - from) * zoom}
            range={chosen} off={!passage.loop} onChoose={inGrid ? undefined : chooseBeats} onPreview={passage.preview} onPick={toggleRange} mover={chosen && !inGrid ? rangeDrag({ clip, range: chosen, inRange: clipboard.inRange, notes, passage, draft, edits }) : undefined} lines={linesOfBars} onMenu={(x, y) => openMenu(x, y, 'ruler')}
            corner={drumView && <DrumsButton track={track} open={!!drumsAt} onOpen={(x, y) => setDrumsAt({ x, y })} />} />
          <div className="roll-main">
            <RollKeys engine={engine} trackId={trackId} pitches={rows.pitches} named={isBase} song={key} drums={drumView} kit={kit} pads={padNames} onMenu={openDrumMenu} />
            <div className={'roll-grid' + (drumView ? ' drums' : '')} ref={area} onPointerDown={notes.gridDown} onContextMenu={e => { e.preventDefault(); openMenu(e.clientX, e.clientY, (e.target as HTMLElement).closest('.rn') ? 'note' : 'grid'); }}
              style={{
                height: rows.pitches.length * row,
                background: `${linesOfBars},${barLines(song, lines, 'var(--grid-line)', bar => gridStep(snap, bar) || beatLine(bar))},${painted}`,
              }}>
              {from < 0 && <div className="roll-out" style={{ left: 0, width: -from * zoom }} />}
              <div className="roll-out" style={{ left: (end - from) * zoom, right: 0 }} />
              {chosen && <div className={'roll-part' + (passage.loop ? '' : ' off')} style={{ left: (chosen.from - from) * zoom, width: (chosen.to - chosen.from) * zoom }} />}
              {steps.on && <div className={'roll-step' + (steps.full ? ' full' : '')} style={{ left: (steps.at - from) * zoom, width: steps.full ? 3 : steps.step * zoom }} />}
              {seen.map((n, i) => (
                <div key={i} className={'rn' + (selected.includes(n) ? ' sel' : '') + (isPlayed(shown, n) ? '' : ' unplayed')}
                  style={{ left: (n.start - from) * zoom, width: (drumView ? hitLength(stepAt(clip.start + n.start, grid)) : n.length) * zoom, top: rows.rowOf(n.pitch) * row, '--vel': `${Math.round(35 + n.vel * 65)}%` } as React.CSSProperties}
                  title={`${nameOf(n)}, velocity ${Math.round(n.vel * 100)}%`}
                  onPointerDown={e => notes.noteDown(e, n, (e.target as HTMLElement).dataset.edge as 'start' | 'end' | undefined)}
                  onDoubleClick={e => notes.noteDouble(e, n)}
                  onContextMenu={() => { if (!selected.includes(n)) notes.select([n]); }}>
                  {!drumView && <><i data-edge="start" /><i data-edge="end" /></>}
                </div>
              ))}
              {takes.beside.map((n, i) => rows.has(n.pitch) && <div key={`b${i}`} className="rn beside" aria-hidden="true" style={{ left: (n.start - clip.start - from) * zoom, width: (drumView ? hitLength(stepAt(n.start, grid)) : n.end - n.start) * zoom, top: rows.rowOf(n.pitch) * row, '--vel': `${Math.round(35 + n.vel * 65)}%` } as React.CSSProperties} />)}
              {!seen.length && <span className="roll-hint">{steps.on ? 'Play a note or a chord to write it at the bright column.' : drumView ? 'Click a cell to add a hit, or drag across several.' : stamp === 'off' ? 'Click to add a note, or drag to draw one.' : 'Click to add a chord, or drag to draw one.'}</span>}
              {notes.box && (
                <div className="roll-box" style={{
                  left: (notes.box.a - from) * zoom, width: (notes.box.b - notes.box.a) * zoom,
                  top: rows.rowOf(notes.box.high) * row, height: (rows.rowOf(notes.box.low) - rows.rowOf(notes.box.high) + 1) * row,
                }} />
              )}
              <CursorLine className="roll-head roll-cursor" xOf={cursorX} />
              <i className="roll-head" ref={head} aria-hidden="true" />
            </div>
          </div>
          {knob && <KnobStrip key={knobs.value('')} trackId={trackId} line={knob} song={draft.shown} beats={beats} zoom={zoom} from={clip.start + from} within={{ from: clip.start, to: clip.start + clip.length }} grid={grid}
            view={{ beatAt: x => clip.start + view.beatAt(x), get scroller() { return scroller.current; }, inset: KEYS }} draft={draft} edits={edits} flash={flash}
            clear={<ClearKnob line={knob} song={song} trackId={trackId} clipIds={[clipId]} what="this clip" edits={edits} />} />}
          {!knob && lane === 'vel' && <VelocityStrip shown={shown} bars={seen} notes={notes} from={from} beats={beats} zoom={zoom} view={view} draft={draft} />}
          {!knob && lane !== 'off' && lane !== 'vel' && <LaneStrip key={lane} kind={lane} clip={clip} shown={shown} from={from} beats={beats} zoom={zoom} grid={grid} view={view} draft={draft} edits={edits} />}
        </div>
      </div>
      {takes.open && <RollTakes scroller={scroller} view={view} at={clip.start} x0={KEYS - (clip.start + from) * zoom} width={KEYS + beats * zoom} placeAt={placeAt}
        rows={{ track: takes.track, song, zoom, grid, bars: song, draft, edits, shows: takes.shows, lineAt: takesX, flash, onOpen, onClose: takes.toggle }} />}
      <DrumNamesContext.Provider value={nameOfDrum}>
      {drumView && <HiddenDrumsLine hidden={drumRows.hidden} held={drumRows.held} onShow={drumEdits.show} />}
      {drumsAt && <DrumPicker {...drumsAt} track={(inGrid?.song ?? song).tracks.find(t => t.id === trackId) ?? track} rows={rows.pitches} now={padsNow} edits={inGrid?.edits ?? edits} hear={hear} onClose={() => { hear([]); setDrumsAt(null); }} />}
      </DrumNamesContext.Provider>
      {drumMenu && <ModuleMenu {...drumMenu} title={nameOfDrum(drumMenu.drum)} onClose={() => setDrumMenu(null)}
        items={[{ act: 'hide', label: 'Hide this drum', disabled: rows.pitches.length < 2, tip: 'Takes its row away. Its hits stay, and a line under the rows tells of them.' }, ...(padsNow.shown ? [{ act: 'pad', label: 'Pad…', tip: 'Choose the pad of your controller that plays it: strike it, or take it from a list.' }] : []), { act: 'choose', label: 'Choose drums…' }]}
        onPick={act => { if (act === 'hide') drumEdits.toggle(drumMenu.drum, false); else setDrumsAt({ x: drumMenu.x, y: drumMenu.y, padOf: act === 'pad' ? drumMenu.drum : undefined }); }} />}
      {rangeMenu.node}
      {menu && (
        <ModuleMenu x={menu.x} y={menu.y} title={says || 'Notes'} onClose={() => setMenu(null)} onPick={pick}
          items={[
            { act: 'copy', label: 'Copy', keys: 'Ctrl+C', disabled: !selected.length },
            { act: 'cut', label: 'Cut', keys: 'Ctrl+X', disabled: !selected.length },
            { act: 'paste', label: 'Paste here', keys: 'Ctrl+V', disabled: menu.beat < 0 || menu.beat >= end || !notesCopied(), tip: 'Adds the copied notes from this place on. The key pastes where the mouse is over the notes, or else at the start of the loop.', sep: true },
            { act: 'dup', label: 'Duplicate', keys: 'Ctrl+D', disabled: !selected.length },
            { act: 'quantize', label: selected.length ? 'Quantize' : 'Quantize all', keys: 'Q', disabled: !grid || !notes.seen.length },
            { act: 'humanize', label: selected.length ? 'Humanize…' : 'Humanize all…', disabled: !notes.seen.length },
            ...(key ? [{ act: 'key', label: `${selected.length ? 'Move' : 'Move all'} into ${keyText}`, disabled: !notes.seen.length }] : []),
            ...(inGrid ? [] : [{ act: 'range', label: selected.length ? 'Choose these beats to play' : 'Choose the whole clip to play', keys: 'R' }]),
            { act: 'all', label: 'Select all', keys: 'Ctrl+A', disabled: !notes.seen.length },
            { act: 'remove', label: 'Remove', keys: 'Del', disabled: !selected.length, sep: true },
          ]} />
      )}
      {human && <HumanizeMenu {...human} edits={edits} onNotes={selected.length ? ([now]) => notes.select(now) : undefined} onClose={() => setHuman(null)} />}
    </section>
  );
}
