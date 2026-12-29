// Choosing which take of a clip plays: the number on a clip that has several, from the rounds of a loop or recorded over each other, and the menu
// it opens. The menu stays open, so that takes can be compared while the song plays, and all that is tried in it is one undo step. The rules are
// in core/takeChoices.ts; takeRows.tsx shows the takes side by side.
import { useEffect, useRef } from 'react';
import { sampleName } from '../../audio/samples';
import { isAudioClip } from '../../core/audioClips';
import { putClip, type Clip, type Song } from '../../core/song';
import { choiceCount, choiceNow, choicesOf, clipSamples, takesIn, withChoice, withoutChoice, withoutOthers } from '../../core/takeChoices';
import { droppingTakes } from '../../core/takePicking';
import { placedClips } from '../../core/timeline';
import { BinIcon } from '../deleteButton';
import { ModuleMenu } from '../moduleMenu';
import { OTHER_TAKES } from './clipMenu';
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
  if (!clip || !isAudioClip(clip) || choiceCount(clip.audio) < 2) return null;
  const at = choiceNow(clip.audio), count = choiceCount(clip.audio);
  /** Of those selected with it, the ones with the same takes, which change together. */
  const samples = (c: Clip) => clipSamples(c).sort().join(' ');
  const alike = () => (selected.includes(clipId) ? placedClips(song, selected).filter(p => p.clip.audio && choiceCount(p.clip.audio) === count && samples(p.clip) === samples(clip)) : placedClips(song, [clipId]));
  const choose = (k: number) => {
    if (k === at) return;
    const ids = alike().map(p => p.clip.id);
    if (!begun.current) edits.begin('Chose the take of a recording');
    begun.current = true;
    edits.set(s => placedClips(s, ids).reduce((z, p) => putClip(z, p.trackId, withChoice(p.clip, k)), s));
  };
  // Rounds of one recording need no name, but recordings laid over each other do
  const nameOf = (k: number) => (clip.audio.spares ? sampleName(takesIn(clip.audio)[choicesOf(clip.audio)[k].take].sample) : undefined);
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
    <ModuleMenu x={x} y={y} title="Which take plays" onPick={act => { if (act === 'rows') rows?.toggle(); else drop(withoutOthers, 'Deleted the other takes'); }} onClose={onClose} items={[
      ...(rows ? [{ act: 'rows', label: rows.open ? 'Hide the takes under the track' : 'Pick parts: show the takes under each other' }] : []),
      OTHER_TAKES,
    ]}>
      <div className="tl-roundlist">
        {Array.from({ length: count }, (_, k) => (
          <div key={k} className="tl-roundrow" role="none">
            <button ref={k === at ? now : undefined} role="menuitemradio" aria-checked={k === at} onClick={() => choose(k)}>
              <span>{takeText(clip, k)}{nameOf(k) && `: ${nameOf(k)}`}</span>{k === at && <i className="modmenu-on" aria-hidden="true">✓</i>}
            </button>
            <button className="tl-rounddel" role="menuitem" aria-label={`Delete ${takeText(clip, k)}`} title={`Delete ${takeText(clip, k)}`} onClick={() => remove(k)}><BinIcon /></button>
          </div>
        ))}
      </div>
    </ModuleMenu>
  );
}
