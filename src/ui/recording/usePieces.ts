// What pressing and dragging do to the pieces in the recording editor. Selecting, moving, trimming and the keys are those of the timeline
// (tracks/useClips.ts), so that both views treat a clip alike. Here are cutting with the Split button on, the line of the volume, and what a
// clip of the grid to launch, which has its place to itself, cannot do.
import { useState } from 'react';
import { hitsOfSamples } from '../../audio/soundAnalysis';
import { gainDb, isAudioClip, withGain, type AudioClip } from '../../core/audioClips';
import { withSemis } from '../../core/audioTurn';
import { splitPlace } from '../../core/clipCut';
import { cutAtAll, hitPlaces, hitsAt, MOST_CUTS, putOnBeat } from '../../core/hits';
import { stretchToGrid } from '../../core/hitStretch';
import { dbOf } from '../../core/levels';
import { gainOfLine, lineOfGain } from '../../core/takeLines';
import { putClip, type Clip, type Song } from '../../core/song';
import { placedClips, type Grid } from '../../core/timeline';
import { useLatest } from '../hooks';
import { pressDrag } from '../tracks/pressDrag';
import type { Draft, SongEdits } from '../tracks/songEdits';
import { addsToSelection, useSelecting } from '../selectMore';
import type { TimelineView, useClips } from '../tracks/useClips';
import type { Hits } from './useHits';

/** Why a clip of the grid cannot be split or moved. */
export const ALONE = 'A place in the grid holds one clip, so it cannot be split or moved here. Put a copy on the timeline to do that.';
/** How near to 0 dB a drag of the volume stays there, and what an arrow key changes, and with Shift, in decibels. */
const NEAR_ZERO = 0.4, KEY_DB = 0.5, KEY_LEAP = 3;

/** The recordings among these clips made louder or softer, by some decibels. */
const louder = (s: Song, ids: readonly string[], db: number) => placedClips(s, ids).reduce((x, p) => (isAudioClip(p.clip) ? putClip(x, p.trackId, withGain(p.clip, db)) : x), s);

/** The recordings among these clips moved by some semitones from where each is. */
const higher = (s: Song, ids: readonly string[], by: number) => placedClips(s, ids).reduce((x, p) => putClip(x, p.trackId, withSemis(p.clip, (p.clip.audio?.semis ?? 0) + by)), s);

/** The handlers. ctx: for decoding; clips: those of the timeline; alone: a clip of the grid is open; height: of a piece, in pixels; onMenu: opens the menu of a piece, or closes it. */
export function usePieces({ ctx, clips, song, edits, draft, view, grid, alone, height, flash, onMenu }: {
  ctx: BaseAudioContext; clips: ReturnType<typeof useClips>; song: Song; edits: SongEdits; draft: Draft; view: TimelineView; grid: Grid; alone: boolean; height(): number;
  flash(text: string): void; onMenu(x: number, y: number, clipId: string, beat: number): void;
}) {
  const [selecting, setSelecting] = useSelecting();
  const [wantsSplit, setWantsSplit] = useState(false), splitting = wantsSplit && !alone && !selecting;
  // A tap either selects a piece or splits it: the one switched on last
  if (selecting && wantsSplit) setWantsSplit(false);
  const setSplitting = (on: boolean) => { if (on) setSelecting(false); setWantsSplit(on); };
  const { selected, select } = clips;
  /** The beat where a press at a screen x would split a clip. free: not on the grid. */
  const cutAt = (clip: Clip, x: number, free: boolean) => splitPlace([clip], view.beatAt(x), free ? 0 : grid);
  const label = (ids: readonly string[]) => `Changed the volume of ${ids.length === 1 ? 'a recording' : 'recordings'}`;

  const pieceDown = (e: React.PointerEvent, trackId: string, clip: AudioClip) => {
    if (!splitting && !alone) { clips.clipDown(e, trackId, clip); return; }
    if (e.button !== 0 || !e.isPrimary) return;
    e.stopPropagation();
    pressDrag(e, {
      scroller: view.scroller, inset: view.inset, pan: true, move: () => {},
      hold: (x, y) => { select([clip.id]); onMenu(x, y, clip.id, view.beatAt(x)); },
      click: p => {
        if (!splitting) { select([clip.id]); return; }
        const beat = cutAt(clip, p.clientX, p.altKey);
        if (beat !== undefined) clips.split(beat, [clip.id]);
      },
    });
  };
  const emptyDown = (e: React.PointerEvent) => {
    if (e.button === 0 && e.isPrimary) pressDrag(e, { scroller: view.scroller, pan: true, move: () => {}, click: () => select([]) });
  };
  /** A press on the line of the volume: a drag changes that of all pieces selected, if it is one of them. */
  const gainDown = (e: React.PointerEvent, clip: AudioClip) => {
    if (e.button !== 0 || !e.isPrimary) return;
    if (addsToSelection(e) || (e.pointerType !== 'mouse' && !selected.includes(clip.id))) return; // a press on the piece itself
    e.stopPropagation();
    const ids = selected.includes(clip.id) ? selected : [clip.id], was = gainDb(clip.audio), line = lineOfGain(clip.audio.gain ?? 1), y0 = e.clientY;
    if (ids !== selected) select(ids);
    pressDrag(e, {
      scroller: view.scroller, inset: view.inset, upDown: true,
      move: p => {
        const to = Math.max(-60, dbOf(gainOfLine(line + (p.clientY - y0) / height())));
        const by = (Math.abs(to) < NEAR_ZERO && !p.altKey ? 0 : Math.round(to * 10) / 10) - was;
        draft.preview(by ? s => louder(s, ids, by) : null);
      },
      drop: () => { draft.commit(label(ids)); view.focus(clip.id); },
      cancel: () => draft.preview(null),
    });
  };
  const gainKey = (e: React.KeyboardEvent, clip: AudioClip) => {
    const way = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
    if (!way || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    const ids = selected.includes(clip.id) ? selected : [clip.id], fn = (s: Song) => louder(s, ids, way * (e.shiftKey ? KEY_LEAP : KEY_DB));
    // Holding the key down is one undo step
    if (e.repeat) edits.set(fn); else edits.change(fn, label(ids));
  };
  /** Cuts the selected pieces at their hits: those that show, or as many of them as would. The parts are selected then. */
  const cutAtHits = async ({ on, share, places }: Hits) => {
    const found = on ? undefined : await hitsOfSamples(ctx, placedClips(song, selected).flatMap(p => p.clip.audio?.sample ?? []));
    const cuts = placedClips(song, selected).flatMap(({ clip }) => (!isAudioClip(clip) ? []
      : [{ id: clip.id, beats: found ? hitPlaces(clip, song, hitsAt(found(clip.audio.sample), share)).map(p => p.beat) : places.get(clip.id) ?? [] }])), count = cuts.reduce((n, c) => n + c.beats.length, 0);
    if (!count) { flash(`No hits ${on ? 'are marked' : 'were found'} in the selected pieces.`); return; }
    if (count > MOST_CUTS) { flash(`That would be ${count} cuts, and ${MOST_CUTS} at once is the most: select fewer pieces, or switch on Hits and mark fewer.`); return; }
    const { song: next, parts } = cutAtAll(song, cuts);
    edits.change(s => (s === song ? next : cutAtAll(s, cuts).song), `Split at ${count === 1 ? 'a hit' : `${count} hits`}`);
    select([...cuts.map(c => c.id), ...parts]);
  };
  /** Puts the selected pieces on the grid, or all if none is selected. */
  const onBeat = (all: readonly string[]) => {
    const ids = selected.length ? selected : all;
    if (putOnBeat(song, ids, grid) === song) { flash('They are on the beat already.'); return; }
    edits.change(s => putOnBeat(s, ids, grid), `Put ${ids.length === 1 ? 'a recording' : 'recordings'} on the beat`);
  };
  const now = useLatest(song);
  /** Stretches the selected pieces, or all if none is selected, so that their hits come to the grid. share: how many of the hits, as marked. */
  const stretchToBeat = async (all: readonly string[], share: number) => {
    const ids = selected.length ? selected : all, one = ids.length === 1;
    const found = await hitsOfSamples(ctx, placedClips(song, ids).flatMap(p => p.clip.audio?.sample ?? [])), hits = (id: string) => hitsAt(found(id), share);
    if (stretchToGrid(now.current, ids, hits, grid) === now.current) { flash(ids.some(id => placedClips(song, [id]).some(p => hits(p.clip.audio?.sample ?? '').length)) ? 'The hits are on the beat already.' : 'No hits were found to put on the beat.'); return; }
    edits.change(s => stretchToGrid(s, ids, hits, grid), `Stretched ${one ? 'a recording' : 'recordings'} to the beat`);
  };
  /** What would change nothing in the selected pieces, by the names of the menu's entries. As long as their hits are not known, those that go by them are not in it. */
  const done = ({ known }: Hits): string[] => {
    const those = placedClips(song, selected).map(p => p.clip).filter(isAudioClip), heard = those.every(c => known(c.audio.sample)), of = (id: string) => known(id) ?? [];
    return [
      ...(heard && !those.some(c => hitPlaces(c, song, of(c.audio.sample)).length) ? ['cuthits'] : []),
      ...(putOnBeat(song, selected, grid) === song ? ['onbeat'] : []),
      ...(heard && stretchToGrid(song, selected, of, grid) === song ? ['stretchbeat'] : []),
    ];
  };
  /** Carries out what the menu of a piece has only here. Returns whether this is one of those. */
  const pick = (act: string, hits: Hits): boolean => {
    if (act === 'cuthits') void cutAtHits(hits);
    else if (act === 'onbeat') onBeat(selected);
    else if (act === 'stretchbeat') void stretchToBeat(selected, hits.share);
    else return false;
    return true;
  };
  /** Keys that a clip of the grid has no use for. Returns whether this is one. */
  const refused = (e: React.KeyboardEvent) => {
    const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
    const moves = k.startsWith('arrow') && !e.shiftKey && !(e.target as HTMLElement).closest('[role=slider],input,select');
    if (!alone || !(ctrl ? ['e', 'd', 'v', 'x'].includes(k) : moves || (k === 'q' && !e.shiftKey))) return false;
    flash(ALONE);
    return true;
  };
  return { splitting, setSplitting, selecting, setSelecting, cutAt, pieceDown, emptyDown, gainDown, gainKey, refused, pick, done, onBeat, stretchToBeat, louderBy: (s: Song, db: number) => louder(s, selected, db), gainLabel: () => label(selected),
    higherBy: (s: Song, semis: number) => higher(s, selected, semis), semisLabel: () => `Transposed ${selected.length === 1 ? 'a recording' : 'recordings'}` };
}
