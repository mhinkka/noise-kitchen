// The dialog shown while clips or a track are turned into recordings of themselves: how far it is, and a button to give up. It closes by itself.
import { useCallback, useEffect, useRef, useState } from 'react';
import { bounce } from '../../audio/bouncer';
import type { Engine } from '../../audio/Engine';
import { RenderCancelled } from '../../audio/offline';
import { bounceLabel, BounceRefused, withBounced, type Bounced, type BounceWhat } from '../../core/bounce';
import { isAllOf } from '../../core/slices';
import type { Song } from '../../core/song';
import { SmallDialog } from '../smallDialog';
import { bounceWork } from './bounceWork';
import type { SongEdits } from './songEdits';

/** What is said when it is done. */
function doneText(before: Song, what: BounceWhat, made: Bounced): string {
  if ('track' in what) return 'The recording is on a new track below, and the track itself is switched off. Its notes are all there: switch it on again to go on with them.';
  if ('join' in what) return `${[...made.values()].some(c => c.length > 1) ? 'They are joined, in parts, as together they are too long for one sample' : 'They are one recording now'}. It is kept with your samples. Undo brings the pieces back.`;
  if ('slice' in what) {
    const t = before.tracks.find(x => x.id === what.slice.track), keys = what.slice.pieces.length;
    return `A new track below plays ${keys === 1 ? 'the piece on C2' : `the ${keys} pieces on keys from C2 up`}${what.slice.fewer ? ', cut only at the strongest hits, as a MULTI has no more keys' : ''}. ${t && isAllOf(t, what.slice) ? 'The old track is switched off.' : 'The pieces are taken away from the old track, which has more to play.'}`;
  }
  return `${what.clips.length === 1 ? 'The clip is a recording' : 'The clips are recordings'} now: split, fade or stretch ${what.clips.length === 1 ? 'it' : 'them'}. Undo brings the notes back.`;
}

/** What is said while it goes on. */
const goingText = (what: BounceWhat) => ('track' in what ? 'The instrument plays all the notes of the track'
  : 'join' in what ? 'The recordings play into one' : 'slice' in what ? 'Each piece becomes a sample of its own'
    : `The instrument plays ${what.clips.length === 1 ? 'the clip' : `${what.clips.length} clips, one by one`}`);

/** onDone: is given the song with the recordings, right after the change. */
export function BounceDialog({ engine, song, what, edits, flash, onDone, onClose }: { engine: Engine; song: Song; what: BounceWhat; edits: SongEdits; flash(text: string): void; onDone(next: Song): void; onClose(): void }) {
  const [share, setShare] = useState(0), stop = useRef(false), started = useRef(false);
  const close = useCallback(() => { stop.current = true; onClose(); }, [onClose]);
  // The song cannot change meanwhile, as the dialog lies over it
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const done = (text: string) => { flash(text); onClose(); };
    bounce(song, what, bounceWork(() => engine), setShare, () => stop.current).then(({ made, warning }) => {
      if (stop.current) return;
      const next = withBounced(song, what, made);
      edits.change(() => next, bounceLabel(song, what));
      onDone(next);
      done(warning ?? doneText(song, what, made));
    }, (e: unknown) => {
      if (stop.current || e instanceof RenderCancelled) return;
      if (!(e instanceof BounceRefused)) console.error(e);
      done(e instanceof BounceRefused ? e.message : `The recording could not be made${e instanceof Error && e.message ? ` (${e.message})` : ''}.`);
    });
  }, [engine, song, what, edits, flash, onDone, onClose]);
  return (
    <SmallDialog id="bounce-title" title="Making a recording" onCancel={close} buttons={<button onClick={close}>Cancel</button>}>
      <p className="empty">{goingText(what)}, faster than you would hear it.</p>
      <progress className="bounce-bar" value={share} max={1} aria-label="Recording" />
    </SmallDialog>
  );
}
