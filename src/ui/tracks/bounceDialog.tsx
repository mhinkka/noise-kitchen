// The dialog shown while clips or a track are turned into recordings of themselves: how far it is, and a button to give up. It closes by itself.
import { useCallback, useEffect, useRef, useState } from 'react';
import { bounce } from '../../audio/bouncer';
import type { Engine } from '../../audio/Engine';
import { RenderCancelled } from '../../audio/offline';
import { bounceLabel, BounceRefused, withBounced, type BounceWhat } from '../../core/bounce';
import type { Song } from '../../core/song';
import { SmallDialog } from '../smallDialog';
import { bounceWork } from './bounceWork';
import type { SongEdits } from './songEdits';

/** What is said when it is done. */
const doneText = (what: BounceWhat) => ('track' in what
  ? 'The recording is on a new track below, and the track itself is switched off. Its notes are all there: switch it on again to go on with them.'
  : `${what.clips.length === 1 ? 'The clip is a recording' : 'The clips are recordings'} now: split, fade or stretch ${what.clips.length === 1 ? 'it' : 'them'}. Undo brings the notes back.`);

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
      done(warning ?? doneText(what));
    }, (e: unknown) => {
      if (stop.current || e instanceof RenderCancelled) return;
      if (!(e instanceof BounceRefused)) console.error(e);
      done(e instanceof BounceRefused ? e.message : `The recording could not be made${e instanceof Error && e.message ? ` (${e.message})` : ''}.`);
    });
  }, [engine, song, what, edits, flash, onDone, onClose]);
  return (
    <SmallDialog id="bounce-title" title="Making a recording" onCancel={close} buttons={<button onClick={close}>Cancel</button>}>
      <p className="empty">{'track' in what ? 'The instrument plays all the notes of the track' : `The instrument plays ${what.clips.length === 1 ? 'the clip' : `${what.clips.length} clips, one by one`}`}, faster than you would hear it.</p>
      <progress className="bounce-bar" value={share} max={1} aria-label="Recording" />
    </SmallDialog>
  );
}
