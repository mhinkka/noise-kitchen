// What shows that a track is frozen: a chip at its name, which also lets it thaw, and a line over its rack, whose panels rest meanwhile.
import { useSyncExternalStore } from 'react';
import type { FrozenState } from '../audio/frozenTracks';
import type { FrozenView } from './useFrozenTracks';

/** What the chip tells of a frozen track. live: its instrument plays, as it is played by hand. */
function telling(state: FrozenState, live: boolean): string {
  if (state === 'empty') return 'There is nothing to record yet: the song has no clips, or is longer than 15 minutes. The instrument plays meanwhile.';
  if (state === 'full') return 'The recordings of other frozen tracks take all the room there is for them, so this instrument still plays itself.';
  if (state === 'failed') return 'This track could not be recorded here, so its instrument still plays itself.';
  if (state === 'making') return 'This track is being recorded. Its instrument plays until that is done.';
  return live ? 'Its instrument plays now, as you can play this track by hand: it is armed, or its notes are open. After that its recording plays again.'
    : 'This track plays as a recording of itself, which spares the processor. You can go on changing it: it is recorded again a moment after.';
}

/** The chip of a frozen track; nothing for another. onThaw: it was clicked. */
export function FrozenChip({ id, name, frozen: { tracks, playing }, onThaw }: { id: string; name: string; frozen: FrozenView; onThaw(): void }) {
  const state = useSyncExternalStore(tracks.subscribe, () => tracks.stateOf(id));
  const done = useSyncExternalStore(tracks.subscribe, () => Math.floor(tracks.progressOf(id) * 100));
  if (!state) return null;
  const rests = playing.has(id);
  return (
    <button className={'frz-chip' + (rests ? '' : ' awake')} aria-label={`Unfreeze ${name}`} data-tip-title="Frozen" data-tip={`${telling(state, !rests)} Click to unfreeze it.`} onClick={onThaw}>
      ❄{state === 'making' ? ` ${done}%` : state === 'ready' ? '' : ' –'}
    </button>
  );
}

/** Over the rack of a track whose instrument rests. */
export const FrozenNote = ({ onThaw }: { onThaw(): void }) => (
  <div className="frz-note" role="note">
    <span>❄ This track is frozen: it plays as a recording, so its keys, scopes and lights rest. You can still change it.</span>
    <button onClick={onThaw}>Unfreeze</button>
  </div>
);
