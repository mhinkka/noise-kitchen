// The song's controls in the toolbar, each an item of its own there: back to the start with play, stop and pause, loop, and the tempo. Record is in
// recordButton.tsx and the playhead's place in songPlace.tsx. Space plays and stops too.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { Engine } from '../audio/Engine';
import { MAX_BPM, MIN_BPM, toggleLoop, type Song } from '../core/song';
import { setTempoAt } from '../core/tempo';
import { LoopIcon } from './loopIcon';
import { PauseButton } from './pauseButton';
import { playOrStop } from './playSong';
import { playsFromLine } from './tracks/timelineCursor';
import { loopToggled } from '../core/undoLabels';

/** What the controls need to change the song (see History). */
interface SongEdits {
  /** Records an undo step and changes the song; the label says what the change does. */
  change(fn: (s: Song) => Song, label: string): void;
}

/** Keys pressed in these are theirs: a field, a control that Space operates, a dialog or a menu. */
const SPACE_TAKEN = 'input,textarea,select,button,a,[contenteditable=true],[role=slider]:not(.tl-bars),[role=dialog],[role=separator],.modmenu';

/** Whether the song is playing, as a hook. */
const usePlaying = (engine: Engine) => useSyncExternalStore(engine.transport.subscribe, () => engine.transport.playing);

/** The control Space belongs to, if any. overNotes: whether the mouse is over the notes of the piano roll, where a control of it that was only clicked, as Snap or Drum editor, does not keep Space. */
function takesSpace(target: EventTarget | null, overNotes: boolean): boolean {
  const control = target instanceof Element ? target.closest(SPACE_TAKEN) : null;
  if (!control) return false;
  return !(overNotes && control.closest('.roll') && !control.closest('[role=dialog],.modmenu') && !control.matches(':focus-visible'));
}

/** Makes Space play and stop the song, wherever the buttons are. Over the notes of the piano roll it plays from the line at the mouse. */
export function useSpacePlays(engine: Engine) {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const play = playsFromLine();
      if (takesSpace(e.target, !!play)) return;
      e.preventDefault();
      // A button still in focus would be pressed as the key comes up
      if (play) document.querySelector<HTMLElement>('.roll-scroll')?.focus({ preventScroll: true });
      playOrStop(engine, play);
    };
    addEventListener('keydown', down);
    return () => removeEventListener('keydown', down);
  }, [engine]);
}

/** Back to the start, play or stop, and pause all sound. */
export function PlayButtons({ engine }: { engine: Engine }) {
  const { transport } = engine, playing = usePlaying(engine);

  return (
    <span className="tgroup tport" role="group" aria-label="Play">
      <button onClick={() => transport.seek(0)} aria-label="Back to the start" title="Back to the start of the song">
        <svg viewBox="0 0 10 10" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M1.5 1.5H3v7H1.5zM8.5 1.5v7L3.5 5z" /></svg>
      </button>
      <button className={playing ? 'on' : ''} aria-pressed={playing} aria-label={playing ? 'Stop the song' : 'Play the song'} onClick={() => playOrStop(engine)}
        title={playing ? 'Stop the song (Space). Sequencers that follow it stop too.' : 'Play the song (Space). It stops by itself after its last bar, and Play then starts it over. With Loop on it starts in the loop. Sequencers with Run on play in time with it.'}>
        <svg viewBox="0 0 10 10" width="12" height="12" aria-hidden="true"><path fill="currentColor" d={playing ? 'M2 2h6v6H2z' : 'M2.5 1.2 8.8 5 2.5 8.8z'} /></svg>
      </button>
      <PauseButton engine={engine} />
    </span>
  );
}

/** Loop on or off. */
export function LoopButton({ song, edits }: { song: Song; edits: SongEdits }) {
  const looping = !!song.loop && !song.loop.off;
  return (
    <span className="tgroup tport">
      <button className={looping ? 'on' : ''} aria-pressed={looping} aria-label="Loop" onClick={() => edits.change(toggleLoop, loopToggled(song))}
        title={looping ? 'Loop: the marked part of the song plays over and over. Click to play on to the end.' : 'Loop: play a part of the song over and over. Choose the part on the strip above the bar numbers in the track view.'}>
        <LoopIcon />
      </button>
    </span>
  );
}

/** The tempo where the playhead is, to read and to change. */
export function SongTempo({ engine: { transport }, song, edits }: { engine: Engine; song: Song; edits: SongEdits }) {
  // With tempo changes in the song, the tempo where the playhead is
  const now = useSyncExternalStore(transport.subscribe, () => transport.bpm), bpm = song.tempos ? now : song.bpm;
  return <Tempo key={bpm} bpm={bpm} onSet={v => edits.change(s => setTempoAt(s, transport.position(), v), `Set the tempo to ${v}`)} />;
}

/** The tempo field. It takes effect on Enter and on leaving the field. */
function Tempo({ bpm, onSet }: { bpm: number; onSet(v: number): void }) {
  const field = useRef<HTMLInputElement>(null);
  const apply = () => {
    const el = field.current!, v = el.valueAsNumber;
    if (Number.isFinite(v) && v !== bpm) onSet(v);
    el.value = String(bpm); // stays if the value was not usable; otherwise the new tempo makes a new field
  };
  return (
    <label className="tb-number" title="The song’s tempo where the playhead is, in beats per minute. Right-click the timeline to change the tempo from some bar on.">
      <input ref={field} type="number" min={MIN_BPM} max={MAX_BPM} step={1} defaultValue={bpm} aria-label="Song tempo"
        onBlur={apply} onKeyDown={e => { if (e.key === 'Enter') apply(); }} />bpm
    </label>
  );
}
