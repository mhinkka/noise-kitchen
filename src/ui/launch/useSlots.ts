// What pressing, dragging and keys do to the clips of the grid: choosing them, moving them to other scenes and tracks, copying and pasting them, and
// making new ones. The rules are in core/launchGrid.ts and core/launchCopy.ts; launching is not here, as it does not change the song.
import { useMemo, useState } from 'react';
import { unlinkClips } from '../../core/clipLinks';
import { copyOfSlots, duplicateSlots, pasteSlots, shiftedSlots, shiftSlots, type SlotAt } from '../../core/launchCopy';
import { roundLength } from '../../core/launch';
import { putSlot, removeSlots, sceneName, scenesOf, slotOf, slotPlace, takesSlots } from '../../core/launchGrid';
import { makeClip, trackName, type Song } from '../../core/song';
import { clipsLabel } from '../../core/undoLabels';
import { useLatest } from '../hooks';
import { pressDrag } from '../tracks/pressDrag';
import type { SongEdits } from '../tracks/songEdits';
import type { ThingOf } from '../../core/pasted';
import { appClipboard, only } from '../appClipboard';
import { addsToSelection } from '../selectMore';
import type { SlotHandlers } from './slotRow';

/** Where the menu of a place is open. clip: the one pressed, if any. */
export type SlotMenuAt = SlotAt & { x: number; y: number; clipId?: string };

/** The place of the grid at a point of the screen. */
const placeAt = (x: number, y: number): SlotAt | undefined => {
  const cell = document.elementFromPoint(x, y)?.closest<HTMLElement>('.lg-cell'), trackId = cell?.closest<HTMLElement>('[data-track]')?.dataset.track;
  return cell && trackId ? { trackId, sceneId: cell.dataset.scene! } : undefined;
};

/** launch: starts, stops or records in a place; scroller: what scrolls while a drag is near its edges; inset: how much of its left the track heads cover. */
export function useSlots({ song, shownId, edits, launch, scroller, inset, flash, onShow, onOpen, onClick }: {
  song: Song; shownId: string; edits: SongEdits; launch(trackId: string, sceneId: string): void; scroller(): HTMLElement | null; inset: number;
  flash(text: string): void; onShow(trackId: string): void; onOpen(clipId: string): void; onClick(clipId: string): void;
}) {
  const [picked, select] = useState<readonly string[]>([]), [over, setOver] = useState<SlotAt | null>(null), [menu, setMenu] = useState<SlotMenuAt | null>(null);
  const selected = picked.filter(id => slotPlace(song, id));
  const focusOn = (at?: SlotAt) => requestAnimationFrame(() => at && document.querySelector<HTMLElement>(`[data-track="${at.trackId}"] [data-scene="${at.sceneId}"]`)?.focus({ preventScroll: true }));

  /** A new clip in an empty place, as long as the others of the scene, opened to be written. */
  const add = ({ trackId, sceneId }: SlotAt) => {
    const clip = makeClip(0, roundLength(song, sceneId));
    edits.change(s => putSlot(s, trackId, sceneId, clip), clipsLabel('Added', 1));
    select([clip.id]);
    return clip.id;
  };
  const remove = () => { if (selected.length) edits.change(s => removeSlots(s, selected), clipsLabel('Removed', selected.length)); };
  const copy = (cut = false) => {
    const copied = copyOfSlots(song, selected);
    if (!copied) return;
    const more = appClipboard.write(copied, song);
    if (cut) remove();
    flash(`${cut ? 'Cut' : 'Copied'} ${selected.length === 1 ? 'the clip' : `${selected.length} clips`}. Paste puts ${selected.length === 1 ? 'it' : 'them'} where the mouse is, here or on the timeline.${more}`);
  };
  /** Where something new goes: the place chosen, or the first empty one of the track on show, if there is one. */
  const placeFor = (): SlotAt | undefined => {
    const chosen = selected[0] ? slotPlace(song, selected[0]) : undefined, scene = scenesOf(song).find(x => !slotOf(song, shownId, x.id));
    return chosen ?? (scene && { trackId: shownId, sceneId: scene.id });
  };
  /** Pastes copied clips: at a place, or else the chosen one, or the first empty one of the track on show. */
  const paste = (copied: ThingOf<'clips'>, at?: SlotAt, linked = false) => {
    const to = at ?? placeFor() ?? { trackId: shownId, sceneId: '' };
    const { song: next, ids, lost } = pasteSlots(song, copied.rows, to.trackId, to.sceneId, linked);
    if (!ids.length) { flash('There is no room for the clips here.'); return; }
    edits.change(s => (s === song ? next : pasteSlots(s, copied.rows, to.trackId, to.sceneId, linked).song), `${clipsLabel('Pasted', ids.length)}${linked ? ', linked' : ''}`);
    select(ids);
    if (lost) flash(`${lost === 1 ? 'One clip' : `${lost} clips`} found no place.`);
  };
  const pasteNow = useLatest(paste);
  /** Pastes from the menu of a place. */
  const pasteFrom = (at: SlotAt, linked: boolean) => { void appClipboard.fetch(only('clips', (x, shift) => pasteNow.current(x, at, shift)), linked); };
  /** Copies of the selected clips in the next scenes with room for them. */
  const duplicate = (linked = false) => {
    if (!selected.length) return;
    const made = duplicateSlots(song, selected, linked);
    if (!made) { flash('There is no room for more scenes.'); return; }
    edits.change(s => (s === song ? made.song : duplicateSlots(s, selected, linked)?.song ?? s), `${clipsLabel('Duplicated', selected.length)}${linked ? ', linked' : ''}`);
    select(made.ids);
  };
  const unlink = () => edits.change(s => unlinkClips(s, selected), clipsLabel('Unlinked', selected.length));

  const latest = useLatest({ song, selected, launch, add, scroller, inset, onShow, onOpen, onClick, edits });
  const on = useMemo((): SlotHandlers => ({
    press: (trackId, sceneId) => { latest.current.launch(trackId, sceneId); },
    open: (trackId, sceneId, clip) => { const l = latest.current, id = clip?.id ?? l.add({ trackId, sceneId }); l.onShow(trackId); if (clip) l.onOpen(id); },
    menu: (x, y, trackId, sceneId, clip) => {
      if (clip && !latest.current.selected.includes(clip.id)) select([clip.id]);
      setMenu({ x, y, trackId, sceneId, clipId: clip?.id });
    },
    down: (e, trackId, sceneId, clip) => {
      if (e.button !== 0 || !e.isPrimary) return;
      const l = latest.current, was = !!clip && l.selected.includes(clip.id), mouse = e.pointerType === 'mouse', add = addsToSelection(e);
      const ids = !clip ? [] : was ? l.selected : add ? [...l.selected, clip.id] : [clip.id];
      if (mouse && clip && !was && !add) select([clip.id]);
      let moves: ReturnType<typeof shiftSlots>, copies = false;
      const end = () => setOver(null);
      pressDrag(e, {
        scroller: l.scroller(), inset: l.inset,
        // A finger moves only a chosen clip, so that the grid can be scrolled from anywhere else
        pan: !clip || (!mouse && !was),
        hold: (x, y) => { if (clip && !was) select([clip.id]); setMenu({ x, y, trackId, sceneId, clipId: clip?.id }); },
        click: () => {
          select(!clip ? [] : !add ? [clip.id] : was ? l.selected.filter(id => id !== clip.id) : ids);
          l.onShow(trackId);
          if (clip) l.onClick(clip.id);
        },
        move: p => {
          const to = placeAt(p.clientX, p.clientY), rows = l.song.tracks.filter(takesSlots).map(t => t.id), cols = scenesOf(l.song).map(x => x.id);
          copies = p.ctrlKey || p.metaKey;
          moves = to && (to.trackId !== trackId || to.sceneId !== sceneId) ? shiftSlots(l.song, ids, rows.indexOf(to.trackId) - rows.indexOf(trackId), cols.indexOf(to.sceneId) - cols.indexOf(sceneId)) : undefined;
          setOver(moves ? to! : null);
        },
        drop: () => {
          end();
          if (!moves) return;
          const done = moves, next = shiftedSlots(l.song, done, copies);
          l.edits.change(s => (s === l.song ? next.song : shiftedSlots(s, done, copies).song), clipsLabel(copies ? 'Copied' : 'Moved', done.length));
          select(next.ids);
        },
        cancel: end,
      });
    },
  }), [latest]);

  /** Carries out a key pressed in the grid. Returns whether it was one of these. */
  const key = (e: React.KeyboardEvent): boolean => {
    const target = e.target as HTMLElement, cell = target.closest<HTMLElement>('.lg-cell');
    if (target.closest('input,select,textarea,[role=menu],[role=dialog],.pal')) return false;
    const at = cell ? { trackId: cell.closest<HTMLElement>('[data-track]')!.dataset.track!, sceneId: cell.dataset.scene! } : undefined, clip = at && slotOf(song, at.trackId, at.sceneId);
    const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && !e.altKey) {
      if (k === 'v') appClipboard.ask(only('clips', (x, shift) => paste(x, at, shift)), e.shiftKey);
      else if (!selected.length || target.closest('.trk-name,.trk-grip')) return false;
      else if (k === 'd') duplicate(e.shiftKey);
      else if ((k === 'c' || k === 'x') && !e.shiftKey && !getSelection()?.toString()) copy(k === 'x');
      else return false;
      return true;
    }
    if ((k === 'delete' || k === 'backspace') && selected.length && !target.closest('.trk-name,.trk-grip')) { remove(); return true; }
    if (k === 'escape' && selected.length) { select([]); return true; }
    if (!at || !cell || target !== cell) return false;
    const step = { arrowleft: [0, -1], arrowright: [0, 1], arrowup: [-1, 0], arrowdown: [1, 0] }[k];
    if (step) {
      const rows = [...document.querySelectorAll<HTMLElement>('.trk-list [data-track]')].filter(r => r.querySelector('.lg-cell')).map(r => r.dataset.track!), cols = scenesOf(song).map(x => x.id);
      const to = { trackId: rows[rows.indexOf(at.trackId) + step[0]] ?? at.trackId, sceneId: cols[cols.indexOf(at.sceneId) + step[1]] ?? at.sceneId }, there = slotOf(song, to.trackId, to.sceneId);
      select(there ? [there.id] : []);
      focusOn(to);
      cell.closest('.tl-scroll')?.querySelector(`[data-track="${to.trackId}"] [data-scene="${to.sceneId}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else if (k === 'enter') { if (!e.repeat) launch(at.trackId, at.sceneId); } else if (k === 'e' && clip) onOpen(clip.id);
    else return false;
    return true;
  };

  return { selected, select, over, menu, closeMenu: () => setMenu(null), on, key, add, copy, paste, pasteFrom, placeFor, duplicate, unlink, remove, nameOf: (at: SlotAt) => `${trackName(song.tracks.find(t => t.id === at.trackId)!)}, ${sceneName(song, at.sceneId)}` };
}

/** The selection of the grid and what is done with it. */
export type Slots = ReturnType<typeof useSlots>;
