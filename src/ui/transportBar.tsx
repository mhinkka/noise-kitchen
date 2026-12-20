// The song's controls in the toolbar: back to the start, play and stop, the playhead's place, and the tempo.
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import type { Engine } from '../audio/Engine';
import { MAX_BPM, MIN_BPM, setTempo, type Song } from '../core/song';
import { barBeat } from '../core/songTime';
import { useRaf } from './hooks';
import { setSettings } from './settings';

/** What the bar needs to change the song (see History). */
interface TempoEdits {
  /** Records an undo step and changes the song. */
  change(fn: (s: Song) => Song): void;
}

/** Keys pressed in these are theirs: a field, a control that Space operates, a dialog or a menu. */
const SPACE_TAKEN = 'input,textarea,select,button,a,[contenteditable=true],[role=slider],[role=dialog],[role=separator],.modmenu';

/** Whether the song is playing, as a hook. */
const usePlaying = (engine: Engine) => useSyncExternalStore(engine.transport.subscribe, () => engine.transport.playing);

/** The transport's buttons, position and tempo. Space plays and stops too. */
export function TransportBar({ engine, bpm, edits }: { engine: Engine; bpm: number; edits: TempoEdits }) {
  const { transport } = engine;
  const playing = usePlaying(engine);
  const place = useRef<HTMLSpanElement>(null);

  const toggle = useCallback(() => {
    if (transport.playing) { transport.stop(); return; }
    // Play also ends a pause, as nothing would be heard otherwise
    engine.setOn(true);
    setSettings({ paused: false });
    transport.play();
  }, [engine, transport]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement)?.closest?.(SPACE_TAKEN)) return;
      e.preventDefault();
      toggle();
    };
    addEventListener('keydown', down);
    return () => removeEventListener('keydown', down);
  }, [toggle]);

  // Written only when it changes, as it is read at every frame
  const shown = useRef('');
  useRaf(() => {
    const text = barBeat(transport.position(), transport.beatsPerBar);
    if (text !== shown.current && place.current) place.current.textContent = shown.current = text;
  }, true);

  return (
    <span className="tgroup tport" role="group" aria-label="Song">
      <button onClick={() => transport.seek(0)} aria-label="Back to the start" title="Back to the start of the song">
        <svg viewBox="0 0 10 10" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M1.5 1.5H3v7H1.5zM8.5 1.5v7L3.5 5z" /></svg>
      </button>
      <button className={playing ? 'on' : ''} aria-pressed={playing} aria-label={playing ? 'Stop the song' : 'Play the song'} onClick={toggle}
        title={playing ? 'Stop the song (Space). Sequencers that follow it stop too.' : 'Play the song (Space). Sequencers with Run on play in time with it.'}>
        <svg viewBox="0 0 10 10" width="12" height="12" aria-hidden="true"><path fill="currentColor" d={playing ? 'M2 2h6v6H2z' : 'M2.5 1.2 8.8 5 2.5 8.8z'} /></svg>
      </button>
      <span className="tport-at" ref={place} title="Where the song is: bar and beat" />
      <Tempo key={bpm} bpm={bpm} onSet={v => edits.change(s => setTempo(s, v))} />
    </span>
  );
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
    <label className="tport-bpm" title="The song’s tempo, in beats per minute">
      <input ref={field} type="number" min={MIN_BPM} max={MAX_BPM} step={1} defaultValue={bpm} aria-label="Song tempo"
        onBlur={apply} onKeyDown={e => { if (e.key === 'Enter') apply(); }} />bpm
    </label>
  );
}
