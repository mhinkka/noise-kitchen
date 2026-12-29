// Choosing which take of a clip plays: the number on a clip that has several, from the rounds of a loop, recorded or put over each other, or made by hand, and the menu
// it opens. The menu stays open, so that takes can be compared while the song plays, and all that is tried in it is one undo step. The rules are
// in core/takeChoices.ts; takeRows.tsx shows the takes side by side.
import { useEffect, useRef } from 'react';
import { sampleName } from '../../audio/samples';
import { noteTakesIn, withNewTake } from '../../core/noteTakes';
import { putClip, type Clip, type Song } from '../../core/song';
import { choicesOf, clipSamples, takeCount, takeNow, takesIn, withChoice, withoutChoice, withoutOthers } from '../../core/takeChoices';
import { droppingTakes } from '../../core/takePicking';
import { placedClips } from '../../core/timeline';
import { BinIcon } from '../deleteButton';
import { ModuleMenu } from '../moduleMenu';
import { NEW_TAKES, otherTakes } from './clipMenu';
import type { SongEdits } from './songEdits';
import { takeText } from './takeRows';

/** The number of the take on a clip. onOpen: opens the menu at a point of the screen. */
export function RoundBadge({ now, count, onOpen }: { now: number; count: number; onOpen(x: number, y: number): void }) {
  const text = `Take ${now + 1} of ${count}`;
  return (
    <button className="tl-round" aria-label={`${text}: choose another`} data-tip-title={text} data-tip="Click to choose which take plays, or to show them under each other and pick the best parts of each."
      onPointerDown={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); }}
      onClick={e => { const r = e.currentTarget.getBoundingClientRect(); onOpen(r.left, r.bottom + 4); }}><span className="tl-roundword">Take </span>{now + 1}/{count} ▾</button>
  );
}

/** Gives a clip of notes a new take, which plays: a copy of the one that played, or an empty one. */
export const addTake = (edits: SongEdits, clipId: string, empty: boolean) =>
  edits.change(s => placedClips(s, [clipId]).reduce((x, p) => putClip(x, p.trackId, withNewTake(p.clip, empty)), s), empty ? 'Added an empty take' : 'Added a take');

/** The menu, for the clip with this id, or for all selected if it is one of them. rows: whether the takes of its track show under each other, where they can. */
export function RoundsMenu({ x, y, clipId, song, selected, edits, rows, onClose }: {
  x: number; y: number; clipId: string; song: Song; selected: readonly string[]; edits: SongEdits; rows?: { open: boolean; toggle(): void }; onClose(): void;
}) {
  const now = useRef<HTMLButtonElement>(null), begun = useRef(false);
  useEffect(() => {
    // After the menu, which gives the keyboard to its first entry
    const t = requestAnimationFrame(() => now.current?.focus());
    return () => cancelAnimationFrame(t);
  }, []);
  const clip = placedClips(song, [clipId])[0]?.clip;
  if (!clip || (clip.audio && takeCount(clip) < 2)) return null;
  const at = takeNow(clip), count = takeCount(clip), { audio } = clip;
  /** Of those selected with it, the ones with the same takes, which change together. */
  const takes = (c: Clip) => (c.audio ? clipSamples(c).sort() : noteTakesIn(c).map(t => t.id)).join(' ');
  const alike = () => (selected.includes(clipId) ? placedClips(song, selected).filter(p => p.clip.kind === clip.kind && takeCount(p.clip) === count && takes(p.clip) === takes(clip)) : placedClips(song, [clipId]));
  const choose = (k: number) => {
    if (k === at) return;
    const ids = alike().map(p => p.clip.id);
    if (!begun.current) edits.begin('Chose a take');
    begun.current = true;
    edits.set(s => placedClips(s, ids).reduce((z, p) => putClip(z, p.trackId, withChoice(p.clip, k)), s));
  };
  // Rounds of one recording need no name, but recordings laid over each other do
  const nameOf = (k: number) => (audio?.spares ? sampleName(takesIn(audio)[choicesOf(audio)[k].take].sample) : undefined);
  /** Deletes takes, as an undo step apart from those chosen before and after. */
  const drop = (left: (c: Clip) => Clip | undefined, label: string) => {
    const ids = alike().map(p => p.clip.id);
    begun.current = false;
    edits.change(s => droppingTakes(s, ids, left), label);
  };
  const remove = (k: number) => {
    drop(c => withoutChoice(c, k), 'Deleted a take');
    if (count === 2) onClose(); else requestAnimationFrame(() => now.current?.focus());
  };
  return (
    <ModuleMenu x={x} y={y} title="Which take plays" onPick={act => { if (act === 'rows') rows?.toggle(); else if (act === 'newtake' || act === 'emptytake') addTake(edits, clipId, act === 'emptytake'); else drop(withoutOthers, 'Deleted the other takes'); }} onClose={onClose} items={[
      ...(rows && count > 1 ? [{ act: 'rows', label: rows.open ? 'Hide the rows of takes' : 'Pick and combine parts: show the takes under each other' }] : []),
      ...(audio ? [] : NEW_TAKES),
      ...(count > 1 ? [otherTakes(!!audio)] : []),
    ]}>
      <div className="tl-roundlist">
        {Array.from({ length: count }, (_, k) => (
          <div key={k} className="tl-roundrow" role="none">
            <button ref={k === at ? now : undefined} role="menuitemradio" aria-checked={k === at} onClick={() => choose(k)}>
              <span>{takeText(clip, k)}{nameOf(k) && `: ${nameOf(k)}`}</span>{k === at && <i className="modmenu-on" aria-hidden="true">✓</i>}
            </button>
            {count > 1 && <button className="tl-rounddel" role="menuitem" aria-label={`Delete ${takeText(clip, k)}`} title={`Delete ${takeText(clip, k)}`} onClick={() => remove(k)}><BinIcon /></button>}
          </div>
        ))}
      </div>
    </ModuleMenu>
  );
}
