// The song's controls in the toolbar: back to the start, play and stop, record, loop, the playhead's place, and the tempo.
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import type { Engine } from '../audio/Engine';
import { MAX_BPM, MIN_BPM, toggleLoop, type Song } from '../core/song';
import { barBeat } from '../core/songTime';
import { setTempoAt } from '../core/tempo';
import { useRaf } from './hooks';
import { LoopIcon } from './loopIcon';
import { playOrStop } from './playSong';
import { setSettings, useSettings } from './settings';
import type { Recording } from './useRecording';

/** What the bar needs to change the song (see History). */
interface SongEdits {
  /** Records an undo step and changes the song. */
  change(fn: (s: Song) => Song): void;
}

/** Keys pressed in these are theirs: a field, a control that Space operates, a dialog or a menu. */
const SPACE_TAKEN = 'input,textarea,select,button,a,[contenteditable=true],[role=slider]:not(.tl-bars),[role=dialog],[role=separator],.modmenu';

/** Whether the song is playing, as a hook. */
const usePlaying = (engine: Engine) => useSyncExternalStore(engine.transport.subscribe, () => engine.transport.playing);

/** The transport's buttons, position and tempo. Space plays and stops too. */
export function TransportBar({ engine, song, edits, recording }: { engine: Engine; song: Song; edits: SongEdits; recording: Recording }) {
  const { transport } = engine;
  // With tempo changes in the song, the tempo where the playhead is
  const now = useSyncExternalStore(transport.subscribe, () => transport.bpm), bpm = song.tempos ? now : song.bpm;
  const { recordKnobs } = useSettings();
  const looping = !!song.loop && !song.loop.off;
  const playing = usePlaying(engine);
  const place = useRef<HTMLSpanElement>(null);

  const toggle = useCallback(() => playOrStop(engine), [engine]);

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
    const left = transport.countdown(); // of the count-in before a recording
    const text = left ? `−${left}` : barBeat(transport.position(), transport.beatsPerBar);
    if (text !== shown.current && place.current) place.current.textContent = shown.current = text;
  }, true);

  return (
    <span className="tgroup tport" role="group" aria-label="Song">
      <button onClick={() => transport.seek(0)} aria-label="Back to the start" title="Back to the start of the song">
        <svg viewBox="0 0 10 10" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M1.5 1.5H3v7H1.5zM8.5 1.5v7L3.5 5z" /></svg>
      </button>
      <button className={playing ? 'on' : ''} aria-pressed={playing} aria-label={playing ? 'Stop the song' : 'Play the song'} onClick={toggle}
        title={playing ? 'Stop the song (Space). Sequencers that follow it stop too.' : 'Play the song (Space). It stops by itself after its last bar, and Play then starts it over. Sequencers with Run on play in time with it.'}>
        <svg viewBox="0 0 10 10" width="12" height="12" aria-hidden="true"><path fill="currentColor" d={playing ? 'M2 2h6v6H2z' : 'M2.5 1.2 8.8 5 2.5 8.8z'} /></svg>
      </button>
      <button className={'rec' + (recording.recording ? ' on' : '')} aria-pressed={recording.recording} aria-label={recording.recording ? 'Stop recording' : 'Record'} onClick={recording.toggle}
        title={recording.recording ? 'Stop recording. The song plays on.' : 'Record what you play on the computer keyboard, the on-screen keys or MIDI as notes on the track shown'}>
        <svg viewBox="0 0 10 10" width="12" height="12" aria-hidden="true"><circle cx="5" cy="5" r="3.6" fill="currentColor" /></svg>
      </button>
      <button className={'recknobs' + (recordKnobs ? ' on' : '')} aria-pressed={recordKnobs} aria-label="Record knobs" onClick={() => setSettings({ recordKnobs: !recordKnobs })}
        title={recordKnobs ? 'Recording also writes the knobs and switches you turn, as lines along the song. Click to record notes only.'
          : 'Record knobs: click, and a recording also writes the knobs and switches you turn, as lines along the song'}>
        <svg viewBox="0 0 10 10" width="12" height="12" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" d="M2.4 8.4a4 4 0 1 1 5.2 0M5 5.4 7 2.9" /></svg>
        <span>Knobs</span>
      </button>
      <button className={looping ? 'on' : ''} aria-pressed={looping} aria-label="Loop" onClick={() => edits.change(toggleLoop)}
        title={looping ? 'Loop: the marked part of the song plays over and over. Click to play on to the end.' : 'Loop: play a part of the song over and over. Choose the part on the strip above the bar numbers in the Tracks view.'}>
        <LoopIcon />
      </button>
      <span className="tport-at" ref={place} title="Where the song is: bar and beat" />
      <Tempo key={bpm} bpm={bpm} onSet={v => edits.change(s => setTempoAt(s, transport.position(), v))} />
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
    <label className="tport-bpm" title="The song’s tempo where the playhead is, in beats per minute. Right-click the timeline to change the tempo from some bar on.">
      <input ref={field} type="number" min={MIN_BPM} max={MAX_BPM} step={1} defaultValue={bpm} aria-label="Song tempo"
        onBlur={apply} onKeyDown={e => { if (e.key === 'Enter') apply(); }} />bpm
    </label>
  );
}
