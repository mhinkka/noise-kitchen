// Choosing which round of a recording plays: the number on a clip recorded over a loop, and the menu it opens. The menu stays open, so that
// rounds can be compared while the song plays, and all that is tried in it is one undo step. The rules are in core/takeRounds.ts.
import { useEffect, useRef } from 'react';
import { isAudioClip, type AudioTake } from '../../core/audioClips';
import { putClip, type Song } from '../../core/song';
import { isWhole, withRound, type Rounds } from '../../core/takeRounds';
import { placedClips, sameRecording } from '../../core/timeline';
import { ModuleMenu } from '../moduleMenu';
import type { SongEdits } from './songEdits';

/** The number of the round on a clip. onOpen: opens the menu at a point of the screen. */
export function RoundBadge({ rounds, onOpen }: { rounds: Rounds; onOpen(x: number, y: number): void }) {
  const text = `Round ${rounds.now + 1} of ${rounds.count}`;
  return (
    <button className="tl-round" aria-label={`${text}: choose another`} data-tip-title={text} data-tip="Recorded over a loop. Click to choose which round plays; split the clip to use parts of several."
      onPointerDown={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); }}
      onClick={e => { const r = e.currentTarget.getBoundingClientRect(); onOpen(r.left, r.bottom + 4); }}>{rounds.now + 1}/{rounds.count}</button>
  );
}

/** The menu, for the clip with this id, or for all selected if it is one of them. */
export function RoundsMenu({ x, y, clipId, song, selected, edits, onClose }: {
  x: number; y: number; clipId: string; song: Song; selected: readonly string[]; edits: SongEdits; onClose(): void;
}) {
  const now = useRef<HTMLButtonElement>(null), begun = useRef(false);
  useEffect(() => {
    // After the menu, which gives the keyboard to its first entry
    const t = requestAnimationFrame(() => now.current?.focus());
    return () => cancelAnimationFrame(t);
  }, []);
  const clip = placedClips(song, [clipId])[0]?.clip;
  if (!clip || !isAudioClip(clip) || !clip.audio.rounds) return null;
  const take: AudioTake = clip.audio, rounds = clip.audio.rounds;
  const choose = (k: number) => {
    if (k === rounds.now) return;
    const ids = sameRecording(song, clip, selected).map(p => p.clip.id);
    if (!begun.current) edits.begin('Chose the round of a recording');
    begun.current = true;
    edits.set(s => placedClips(s, ids).reduce((z, p) => putClip(z, p.trackId, withRound(p.clip, k)), s));
  };
  return (
    <ModuleMenu x={x} y={y} title="Which round plays" items={[]} onPick={() => { /* its entries are below */ }} onClose={onClose}>
      <div className="tl-roundlist">
        {Array.from({ length: rounds.count }, (_, k) => (
          <button key={k} ref={k === rounds.now ? now : undefined} role="menuitemradio" aria-checked={k === rounds.now} onClick={() => choose(k)}>
            <span>Round {k + 1}{!isWhole(rounds, k, take.secs) && ' (a part)'}</span>{k === rounds.now && <i className="modmenu-on" aria-hidden="true">✓</i>}
          </button>
        ))}
      </div>
    </ModuleMenu>
  );
}
