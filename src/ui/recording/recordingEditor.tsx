// The recording editor: the recordings of one track drawn large along the song, in the place of the piano roll, to split them and move, trim, fade
// and mix the pieces with an eye on the wave. This file lays it out; usePieces.ts holds what is done to the pieces, pieceWaves.tsx draws
// them, and the rules are in core/recordingPieces.ts. See decision 126.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Engine } from '../../audio/Engine';
import { sampleName } from '../../audio/samples';
import { isAudioClip } from '../../core/audioClips';
import { withBpm } from '../../core/audioTime';
import { barsBetween, barsOf } from '../../core/bars';
import { splitPlace } from '../../core/clipCut';
import { droppedOnto } from '../../core/clipOrder';
import { joinsOf, whyNotJoinAll } from '../../core/joinClips';
import { overlapWays } from '../../core/clipOverlap';
import { dbText } from '../../core/levels';
import { lengthText, recordingsOn, recordingZooms, zoomToFit, type Opened } from '../../core/recordingPieces';
import { type Clip, type Song } from '../../core/song';
import { lineOfGain } from '../../core/takeLines';
import { barBeat, secondsBetween } from '../../core/songTime';
import { timeText } from '../../core/analysis/words';
import { choiceCount, choiceNow } from '../../core/takeChoices';
import { canStack } from '../../core/takePicking';
import { barStep, gridOf, placedClips, snapTo, spanOf } from '../../core/timeline';
import { whyNotHeard } from '../../core/heardSong';
import type { AnalyseSubject } from '../analysis/subject';
import { useLatest, useRaf } from '../hooks';
import { LaunchClipButton, useLaunchedClip } from '../launch/launchedClip';
import { scenesMenu } from '../launch/scenesMenu';
import { ModuleMenu } from '../moduleMenu';
import { CloseEditor } from '../passage/closeEditor';
import { PassageBar } from '../passage/passageBar';
import { PassageRuler } from '../passage/passageRuler';
import { usePassage } from '../passage/usePassage';
import { setSettings, useSettings } from '../settings';
import { keysIn } from '../shortcuts';
import { LANE_HEIGHT } from '../roll/laneFrame';
import { Toolbar } from '../toolbar';
import { ClipEdges } from '../tracks/clipEdges';
import { ClipFades } from '../tracks/clipFades';
import { clipItems } from '../tracks/clipMenu';
import { FitMark } from '../tracks/fitMenu';
import { FollowMark } from '../tracks/followMark';
import { followItems } from '../tracks/followMenu';
import { ClipNotes } from '../tracks/clipNotes';
import { OverlapDialog } from '../tracks/overlapDialog';
import { RoundBadge } from '../tracks/roundsMenu';
import { useFollowPlayhead, useTimelineBeats, useZoomSteps } from '../tracks/scrolling';
import { useDraft, type SongEdits } from '../tracks/songEdits';
import { SnapChoice } from '../tracks/snapChoice';
import { takePeaks } from '../tracks/takePeaks';
import { partSelected, useTellSelected } from '../tracks/selectedStretch';
import { CursorLine, placeOfPlayhead, useCursorFollowed, useTellCursor, type CursorAt } from '../tracks/timelineCursor';
import { holdKey } from '../appClipboard';
import { SoloToggle } from '../tracks/trackMix';
import { useClipActs } from '../tracks/useClipActs';
import { useClips, type ClipPicks, type TimelineView } from '../tracks/useClips';
import { useFades } from '../tracks/useFades';
import type { Recording } from '../useRecording';
import { keptText, useKeptScroll, useLeft } from '../viewMemory';
import { EditorTitle } from '../passage/editorTitle';
import { changedKnobs } from '../../core/clipLines';
import { PieceHits } from './pieceHits';
import { PieceBack, PieceHitsButton, PieceTempo, PieceTranspose, PieceVolume } from './pieceControls';
import { takeRowsOf, type InRow } from '../../core/takeRows';
import { PartBorders } from '../tracks/partBorders';
import { TakeRows, useOpenTakes } from '../tracks/takeRows';
import { LaneChoice, PieceStrip, reachFor } from './pieceStrip';
import { KnobStrip, useKnobLanes } from '../roll/knobStrip';
import { useViewPart } from './viewPart';
import { PieceWaves } from './pieceWaves';
import { useHits } from './useHits';
import { usePart } from './usePart';
import { ALONE, usePieces } from './usePieces';

/** How far past the end of a row of pieces one may be dragged to go there, in pixels. */
const NEAR_END = 10;
/** The height of a row of takes, in pixels, as in 29-takes.css, and the least that they leave for the waves: with more takes the editor scrolls. */
const TAKE_ROW = 38, LEAST_WAVES = 130;
/** The rows of takes that show here. */
const ofRecordings = (r: InRow) => !!r.clip.audio;
/** The height of the ruler, in pixels. */
const RULER = 20;
const nothing = () => {};

/** The editor. clipId: the recording to show, whose track is shown; opened: what was asked for, a new object each time, as when the same one is clicked again. picks: the clips selected, here and on the timeline. edits: the song's. */
export function RecordingEditor({ engine, song, clipId, opened, picks, edits, grid: inGrid, recording, flash, onOpen, onSampleInfo, onAnalyse, onRebuild, onClose }: {
  engine: Engine; song: Song; clipId: string; opened: Opened; picks: ClipPicks; edits: SongEdits; recording: Recording; flash(text: string): void;
  /** For a clip of the grid to launch, which `song` holds alone (ui/launch/slotEdits.ts): the song it is really in, and what launches it. */
  grid?: { song: Song; launch(trackId: string, sceneId: string): void };
  onOpen(clipId: string): void; onSampleInfo(id: string): void; onAnalyse(s: AnalyseSubject): void; onRebuild(clipId: string): void; onClose(): void;
}) {
  const { transport } = engine, { timelineSnap: snap, followPlayhead, recLane, recPart } = useSettings();
  const alone = !!inGrid, grid = gridOf(snap, song), draft = useDraft(song, edits), { shown } = draft;
  const { trackId, clip: first } = placedClips(song, [clipId])[0], track = song.tracks.find(t => t.id === trackId)!;
  const pieces = useMemo(() => recordingsOn(shown.tracks.find(t => t.id === trackId)), [shown, trackId]);
  const knobs = useKnobLanes(shown, trackId, alone), knob = knobs.shown;
  const [chosenReach, setReach] = useState(2), reach = reachFor(chosenReach, pieces, song);
  const others = (shown.tracks.find(t => t.id === trackId)?.clips ?? []).filter(c => !isAudioClip(c));
  const scroller = useRef<HTMLDivElement>(null), area = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; clipId: string; beat: number } | null>(null);

  // Opens as near as fits the recording, or as near as before the page was loaded again
  const [size, setSize] = useState({ w: 0, h: 0 }), [near, setZoom] = useState<number | null>(() => Number(keptText('recording zoom')) || null);
  const ofSong = useTimelineBeats(transport, shown);
  const beats = Math.max(alone ? Math.ceil(first.length) + song.beatsPerBar : ofSong, near ? size.w / near : 0), zooms = recordingZooms(beats), zoom = near ?? zooms[0];
  useLeft('recording zoom', near === null ? null : String(near));
  const fit = useLatest((width: number) => zoomToFit(first.length, width, zooms));
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => {
      const w = Math.floor(e.contentRect.width), h = Math.floor(e.contentRect.height);
      setSize({ w, h });
      if (w) setZoom(z => z ?? fit.current(w));
    });
    ro.observe(scroller.current!);
    return () => ro.disconnect();
  }, [fit]);
  const openTakes = useOpenTakes(song, edits, 'editor'), takesOpen = openTakes.has(trackId);
  const rowsOfTakes = useMemo(() => (alone || !takesOpen ? 0 : takeRowsOf({ clips: pieces }).length), [alone, takesOpen, pieces]);
  const takesHeight = rowsOfTakes && rowsOfTakes * TAKE_ROW + 1, height = Math.max(takesHeight && LEAST_WAVES, size.h - RULER - takesHeight - (knob || recLane !== 'off' ? LANE_HEIGHT + 1 : 0));

  const view: TimelineView = {
    beatAt: x => (x - area.current!.getBoundingClientRect().left) / zoom,
    rowAt: () => 0,
    get scroller() { return scroller.current; },
    inset: 0,
    focus: id => requestAnimationFrame(() => (id ? area.current?.querySelector<HTMLElement>(`[data-clip="${id}"]`) : scroller.current)?.focus({ preventScroll: true })),
  };
  const launched = useLaunchedClip(engine, inGrid?.song ?? song, clipId, inGrid?.launch);
  const clips = useClips({ song, picks, rowIds: [trackId], only: isAudioClip, fingerDrags: true, edits, draft, view, grid, playhead: () => transport.position(), flash, onShow: nothing,
    onto: (ids, held, beat, by) => {
      const to = droppedOnto(recordingsOn(track), ids, held, beat, by, NEAR_END / zoom), on = (cs: readonly Clip[]) => cs.map(clip => ({ trackId, clip }));
      return to && { settled: on(to.settled), lifted: on(to.lifted) };
    }, onClick: nothing, onOpen: nothing,
    onMenu: (x, y, at) => { if ('clipId' in at) setMenu({ x, y, ...at }); } });
  const { selected, lifted } = clips, chosen = placedClips(song, selected).map(p => p.clip).filter(isAudioClip), lead = chosen[0];
  // Looked at so closely that what is asked for next would not fit, it opens anew
  const [was, setWas] = useState<Opened | null>(null);
  if (was !== opened) {
    setWas(opened);
    if (was && near && first.length * near > size.w) setZoom(zoomToFit(first.length, size.w, zooms));
  }
  const acts = useClipActs({ engine, song, clips, edits, takes: alone ? undefined : openTakes, flash, onOpen, onJoined: ids => onOpen(ids[0]), onSampleInfo, onAnalyse, onRebuild });
  const openPiece = (x: number, y: number, id: string, beat: number) => setMenu({ x, y, clipId: id, beat });
  const does = usePieces({ ctx: engine.ctx, clips, song, edits, draft, view, grid, alone, height: () => height, flash, onMenu: openPiece }), { splitting } = does;
  // Dragging selects a part while its button is on, unless Split or Select asks for something else meanwhile
  const parting = recPart && !splitting && !does.selecting, chosenPart = usePart({ song, trackId, clips, draft, edits, view, grid, alone, flash, onPieceMenu: openPiece }), { part } = chosenPart;
  const setParting = (on: boolean) => { if (on) { does.setSplitting(false); does.setSelecting(false); } setSettings({ recPart: on }); };
  const hits = useHits(engine.ctx, pieces, shown, !alone, !!menu), marked = [...hits.places].reduce((n, [id, at]) => n + (!selected.length || selected.includes(id) ? at.length : 0), 0);
  const cutHere = useLatest((id: string, beat: number) => clips.split(beat, [id])), [cutHit] = useState(() => (id: string, beat: number) => cutHere.current(id, beat));
  const fades = useFades({ tempo: song, edits, draft, view, selected, select: clips.select });

  // The passage is a part of the song: the beats chosen on the ruler, or else the part or the pieces selected, or all
  const all = useMemo((): Clip => ({ id: clipId, kind: 'notes', start: 0, length: beats, notes: [] }), [clipId, beats]);
  const span = spanOf((chosen.length ? chosen : pieces).map(clip => ({ trackId, clip })));
  const passage = usePassage(engine, song, edits, all, recording, { whole: part ?? (span && { from: span.start, to: span.end }), apart: !!inGrid }), { range } = passage;
  // For the status bar: the beats being dragged, the part selected, or else the beats chosen
  useTellSelected(partSelected, inGrid ? null : passage.drawing ? range : part ?? range);

  // In sight as it opens, in the middle; and when it is asked for again, if it is not
  const target = useLatest({ first, zoom, pieces });
  const ready = near !== null && size.w > 0;
  useLayoutEffect(() => {
    const s = scroller.current!, { first: c, zoom: z } = target.current, left = c.start * z, right = left + c.length * z;
    if (!ready || (left >= s.scrollLeft - 1 && right <= s.scrollLeft + s.clientWidth + 1 && s.scrollLeft > 0)) return;
    s.scrollLeft = Math.min(left - 24, left - (s.clientWidth - c.length * z) / 2);
  }, [opened, ready, target]);
  // Once what was asked for is gone, as after an undo, and nothing else is in sight, goes to what is left
  useLayoutEffect(() => {
    const s = scroller.current!, { first: c, zoom: z, pieces: all } = target.current;
    if (all.some(p => p.start * z < s.scrollLeft + s.clientWidth && (p.start + p.length) * z > s.scrollLeft)) return;
    s.scrollLeft = c.start * z - 24;
  }, [clipId, target]);
  useEffect(() => { scroller.current!.focus({ preventScroll: true }); }, []);
  const lanePart = useViewPart(scroller, size.w, zoom);
  useKeptScroll(scroller, 'recording', alone ? clipId : trackId, ready);
  const zoomBy = useZoomSteps(scroller, zoom, 0, setZoom, zooms);

  /** Where the playhead is, in pixels, or null while a clip of the grid does not play. */
  const playheadX = () => {
    const beat = inGrid ? launched.phase() : transport.position();
    return beat === undefined ? null : beat * zoom;
  };
  useFollowPlayhead(scroller, transport, 0, playheadX, followPlayhead);
  const head = useRef<HTMLElement>(null), headAt = useRef('');
  useRaf(() => {
    const x = playheadX(), to = x === null ? 'translateX(-9px)' : `translateX(${x.toFixed(1)}px)`;
    if (head.current && headAt.current !== to) head.current.style.transform = headAt.current = to;
  }, true);

  /** Where the mouse is, as a beat, for pasting there. */
  const mouse = useRef<number | null>(null);
  // The line where the mouse is, or with Split on where the cut would come, which the timeline shows too
  const cursor = useTellCursor((x, free) => {
    const at = view.beatAt(x), over = splitting ? [...pieces].reverse().find(c => at >= c.start && at < c.start + c.length) : undefined;
    const beat = splitting ? over && does.cutAt(over, x, free) : Math.max(0, free ? at : snapTo(at, grid));
    return beat === undefined ? null : { trackId, beat, apart: alone };
  });
  /** Where a place in the song is here, in pixels; a clip of the grid has none of the timeline's. */
  const cursorX = (at: CursorAt) => (alone && !at.apart ? null : at.beat * zoom);
  useCursorFollowed(scroller, cursorX, 0, !followPlayhead);
  const moved = (e: React.PointerEvent) => { mouse.current = e.pointerType === 'mouse' ? view.beatAt(e.clientX) : null; };
  const left = () => { mouse.current = null; };
  const paste = (linked: boolean) => chosenPart.paste(mouse.current === null ? placeOfPlayhead(transport, grid) : Math.max(0, snapTo(mouse.current, grid)), linked);
  const onKey = (e: React.KeyboardEvent): boolean => {
    const field = !!(e.target as HTMLElement).closest('input,select,textarea,[role=menu],[role=dialog]'), k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
    if (field) return false;
    if (e.shiftKey && !ctrl && e.code === 'Space') { if (!e.repeat) (inGrid ? launched.toggle : passage.play)(); return true; }
    if (chosenPart.key(e)) return true;
    if (k === 'escape') { if (splitting) does.setSplitting(false); else onClose(); return true; }
    if (does.refused(e)) return true;
    if (k === 'q' && !ctrl && !e.altKey) {
      const ids = pieces.map(c => c.id);
      if (grid && !e.repeat) { if (e.shiftKey) does.stretchToBeat(ids, hits.share); else does.onBeat(ids); }
      return true;
    }
    if (ctrl && !e.altKey && k === 'v') { paste(e.shiftKey); return true; }
    if (ctrl && !e.altKey && !e.shiftKey && (k === 'c' || k === 'x') && selected.length) { acts.copy(k === 'x'); return true; }
    return clips.key(e);
  };

  const every = barStep(song.beatsPerBar * zoom), bars = useMemo(() => barsOf({ beatsPerBar: song.beatsPerBar, meters: song.meters }), [song.beatsPerBar, song.meters]);
  const numbers = useMemo(() => barsBetween(bars, 0, beats).filter(b => b.index % every === 0).map(b => ({ bar: b.index + 1, beat: b.start })), [bars, beats, every]);
  const menuClip = menu ? pieces.find(c => c.id === menu.clipId) : undefined, splitBeat = menu && menuClip ? splitPlace([menuClip], menu.beat, grid) : undefined;
  const text = (n: number) => `${+n.toFixed(2)} ${n === 1 ? 'beat' : 'beats'}`;
  const told = lead ?? (pieces.length === 1 ? pieces[0] : undefined);
  const says = part ? `${timeText(secondsBetween(song, part.from, part.to))}, ${text(part.to - part.from)} from ${barBeat(part.from, bars)}` : splitting ? 'Click where to split' : hits.busy ? 'Listening for hits…' : hits.on ? `${marked} ${marked === 1 ? 'hit' : 'hits'}${chosen.length ? ' in what is selected' : ''}` : chosen.length > 1 ? `${chosen.length} pieces` : told ? `${lengthText(told, song)}, ${text(told.length)} at ${barBeat(told.start, bars)}` : '';
  const place = range ? `${text(range.to - range.from)} from ${barBeat(range.from, bars)}` : part ? 'the selected part' : chosen.length ? (chosen.length > 1 ? 'the selected pieces' : 'the selected piece') : 'all recordings of the track';

  return (
    <section className={'roll rec-editor' + (splitting ? ' splitting' : '') + (parting ? ' parting' : '') + (alone ? ' alone' : '') + (lifted.length ? ' lifting' : '')} aria-label="Audio editor" style={{ '--trk': track.color, '--keys': '0px' } as React.CSSProperties}
      onKeyDown={e => { if (onKey(e)) { holdKey(e); e.stopPropagation(); } }}>
      <Toolbar id="recording" guide="sample" className="viewbar" nodes={{
        close: <CloseEditor what="the audio editor" onClose={onClose} />,
        clip: <EditorTitle track={track} more={inGrid ? launched.scene : sampleName((lead ?? pieces[0])?.audio.sample ?? '') ?? 'Recording'} />,
        play: inGrid ? <LaunchClipButton clip={launched} /> : <PassageBar passage={passage} place={place} of="recording" noRecord />,
        others: !inGrid && <SoloToggle track={track} edits={edits} alone />,
        part: (
          <button className={'tl-metro' + (parting ? ' on' : '')} aria-pressed={parting} onClick={() => setParting(!parting)}
            title={keysIn(parting ? 'Select part: drag over the wave to select a part of it. Then right-click it, or hold a finger on it, to copy it, cut it out, delete it or paste over it (Ctrl+C, Ctrl+X, Del and Ctrl+V). Drag its borders to change its length. It snaps to the grid chosen in Snap, unless you hold Alt. Click here to move pieces by dragging again.'
              : 'Select part: click here, then drag over the wave to select a part of it, to copy, cut or delete it, or to paste over it. The recording itself is never changed.')}><i className="swled" />Select part</button>
        ),
        split: (
          <button className={'tl-metro' + (splitting ? ' on' : '')} aria-pressed={splitting} disabled={alone} onClick={() => does.setSplitting(!splitting)}
            title={alone ? ALONE : splitting ? 'Split: click a piece to split it there. It snaps to the grid chosen in Snap, unless you hold Alt. Click here again when you are done (Esc).' : 'Split: click here, and then a piece, at the place to split it (Ctrl+E splits the selected pieces at the playhead).'}><i className="swled" />Split</button>
        ),
        hits: <PieceHitsButton hits={hits} why={alone ? ALONE : undefined} />,
        says: <span className="roll-says" role="status">{says}</span>,
        volume: <PieceVolume clip={lead} change={does.louderBy} edits={edits} label={does.gainLabel} />,
        transpose: <PieceTranspose clip={lead} change={does.higherBy} edits={edits} label={does.semisLabel} />,
        back: <PieceBack clip={lead} onBack={acts.turn} />,
        tempo: <PieceTempo clip={lead} song={song} selected={selected} edits={edits} onFit={(x, y) => { if (lead) acts.openFit(x, y, lead.id); }}
          change={() => acts.change(c => withBpm(c, undefined, song), chosen.length > 1 ? 'Gave recordings their own speed back' : 'Gave a recording its own speed back')} />,
        snap: <SnapChoice title="What pieces, their edges and cuts snap to, here and on the timeline. Hold Alt to place them freely." />,
        lane: <LaneChoice lane={recLane} knobs={knobs} trackId={trackId} selected={selected.length > 0} onChoose={lane => setSettings({ recLane: lane })} reach={reach} wide={reachFor(0, pieces, song) > 0} onReach={setReach} ids={selected.length ? selected : pieces.map(c => c.id)} song={song} edits={edits} />,
        zoom: (
          <span className="tgroup">
            <button className="icon" aria-label="Zoom the recording out" title={keysIn('Zoom out (Ctrl + mouse wheel)')} disabled={zoom <= zooms[0]} onClick={() => zoomBy(-1, size.w / 2)}>−</button>
            <button className="icon" aria-label="Zoom the recording in" title={keysIn('Zoom in (Ctrl + mouse wheel), until you see the wave itself')} disabled={zoom >= zooms[zooms.length - 1]} onClick={() => zoomBy(1, size.w / 2)}>+</button>
          </span>
        ),
      }} />
      <div className="roll-scroll" ref={scroller} onScroll={cursor.scrolled} tabIndex={0} role="group" aria-label="Recordings of the track. Tab goes to a piece. Then the left and right arrows move it, Shift with them changes its length, and Delete removes it.">
        <div className="roll-body" {...cursor.body} style={{ width: Math.max(size.w, beats * zoom) }}>
          <PassageRuler clip={all} view={view} grid={grid} numbers={numbers} zoom={zoom} left={beat => beat * zoom} range={range} off={!passage.loop} onChoose={inGrid ? undefined : passage.choose} onPreview={passage.preview} />
          <div className="rec-area" ref={area} style={{ height }} onPointerDown={parting ? e => chosenPart.down(e) : does.emptyDown} onPointerMove={moved} onPointerLeave={left} onContextMenu={e => { e.preventDefault(); chosenPart.openMenu(e.clientX, e.clientY, Math.max(0, view.beatAt(e.clientX))); }}>
            {others.map(c => <div key={c.id} className="rec-notes" title="A clip of notes on the same track" style={{ left: c.start * zoom, width: c.length * zoom }}><ClipNotes clip={c} zoom={zoom} tempo={song} /></div>)}
            {/* Those being dragged lie over the others */}
            {[...pieces.filter(c => !lifted.includes(c.id)), ...pieces.filter(c => lifted.includes(c.id))].map(c => <div key={c.id} className={'rec-back' + (selected.includes(c.id) ? ' sel' : '')} style={{ left: c.start * zoom, width: c.length * zoom }} />)}
            {range && <div className={'roll-part' + (passage.loop ? '' : ' off')} style={{ left: range.from * zoom, width: (range.to - range.from) * zoom }} />}
            {ready && <PieceWaves clips={pieces} lifted={lifted} song={shown} zoom={zoom} snap={snap} width={size.w} height={height} scroller={scroller} />}
            {pieces.map(c => {
              const sel = selected.includes(c.id), gain = c.audio.gain ?? 1;
              return (
                <div key={c.id} data-clip={c.id} className={'tl-clip tl-audio rec-piece' + (sel ? ' sel' : '')} tabIndex={0} role="button" aria-pressed={sel}
                  aria-label={`Recording at ${barBeat(c.start, bars)}, ${lengthText(c, song)}, ${text(c.length)}, ${dbText(gain)} dB`}
                  style={{ left: c.start * zoom, width: c.length * zoom, ...(c.loop ? { '--round': `${c.loop * zoom}px` } : {}) } as React.CSSProperties}
                  onPointerDown={e => { if (parting) chosenPart.down(e, c.id); else does.pieceDown(e, trackId, c); }}
                  onContextMenu={e => {
                    const beat = Math.max(0, view.beatAt(e.clientX));
                    if (chosenPart.holds(beat)) return;
                    e.preventDefault();
                    e.stopPropagation();
                    if (!sel) clips.select([c.id]);
                    openPiece(e.clientX, e.clientY, c.id, beat);
                  }}>
                  {takePeaks.get(c.audio.sample) === 'missing' && <span className="tl-missing">This recording is not in this browser: open the song’s file to bring it back.</span>}
                  {c.loop && <span className="tl-rounds" />}
                  <ClipEdges clip={c} width={c.length * zoom} onDown={(e, edge, stretch) => clips.edgeDown(e, trackId, c, edge, stretch)} />
                  <i className="rec-gain" role="slider" tabIndex={sel ? 0 : -1} aria-label="Volume of the piece" aria-valuenow={Math.round(gain * 100) / 100} aria-valuemin={0} aria-valuetext={`${dbText(gain)} dB`} style={{ top: `${lineOfGain(gain) * 100}%` }}
                    onPointerDown={e => does.gainDown(e, c)} onKeyDown={e => does.gainKey(e, c)}><b>{dbText(gain)} dB</b></i>
                  <ClipFades clip={c} trackId={trackId} tempo={shown} selected={sel} on={fades} />
                  {choiceCount(c.audio) > 1 && <RoundBadge now={choiceNow(c.audio)} count={choiceCount(c.audio)} onOpen={(x, y) => acts.openRounds(x, y, c.id)} />}
                  <FollowMark clip={c} />
                  <FitMark take={c.audio} />
                </div>
              );
            })}
            {part && (
              <div className="rec-part" style={{ left: part.from * zoom, width: (part.to - part.from) * zoom }}>
                <PartBorders part={part} bars={bars} {...chosenPart.borders} />
              </div>
            )}
            {ready && hits.on && !lifted.length && <PieceHits places={hits.places} zoom={zoom} width={size.w} scroller={scroller} onCut={cutHit} />}
            <CursorLine className="roll-head roll-cursor" xOf={cursorX} />
            <i className="roll-head" ref={head} aria-hidden="true" />
          </div>
          {rowsOfTakes > 0 && ready && (
            <div className="rec-takes">
              <TakeRows track={shown.tracks.find(t => t.id === trackId)!} shows={ofRecordings} song={song} zoom={zoom} grid={grid} bars={bars} view={view} draft={draft} edits={edits} apart lineAt={cursorX} flash={flash} onClose={() => openTakes.toggle(trackId)} />
            </div>
          )}
          {knob && ready && <KnobStrip key={knobs.value('')} trackId={trackId} line={knob} song={shown} beats={beats} zoom={zoom} part={lanePart} grid={grid} view={view} draft={draft} edits={edits} flash={flash} />}
          {!knob && recLane !== 'off' && ready && <PieceStrip lane={recLane} reach={reach} trackId={trackId} song={song} pieces={recordingsOn(track)} shown={pieces} selected={selected} beats={beats} zoom={zoom} width={size.w} grid={grid} scroller={scroller} view={view} draft={draft} edits={edits} />}
        </div>
      </div>
      {menu && menuClip && (
        <ModuleMenu x={menu.x} y={menu.y} title={selected.length > 1 ? `${selected.length} pieces` : `Recording, ${dbText(menuClip.audio.gain ?? 1)} dB`} onClose={() => setMenu(null)}
          onPick={act => { if (act === 'paste') chosenPart.paste(snapTo(menu.beat, grid), false, true); else if (!does.pick(act, hits)) acts.pick(act, { x: menu.x, y: menu.y, clipId: menu.clipId, splitBeat }); }}
          items={clipItems({ where: alone ? 'slot' : 'editor', take: menuClip.audio, hits: { marked: hits.on ? marked : undefined, grid: !!grid, done: does.done(hits) }, unheard: whyNotHeard(menuClip), allSelected: clips.allSelected, joins: chosen.length > 1, unjoined: whyNotJoinAll(joinsOf(song, selected)), repeats: clips.repeats, gaps: clips.gaps, crossfades: overlapWays(song, selected).crossfade, stacks: canStack(song, [menu.clipId]),
            splitAt: splitBeat === undefined ? undefined : barBeat(splitBeat, bars), follow: alone ? [] : followItems(song, selected), notes: false, linked: false, knobs: alone ? [] : changedKnobs(song, selected), grid: linked => scenesMenu(song, selected, linked, edits, flash) })} />
      )}
      {chosenPart.menu}
      {clips.asking && <OverlapDialog under={clips.asking.under} ways={clips.asking.ways} onChoose={clips.settle} />}
      {acts.boxes}
    </section>
  );
}
