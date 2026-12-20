// Arming a track and recording it: what the record buttons do, and writing the recorded notes into the song.
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { Engine } from '../audio/Engine';
import { uid } from '../core/patch';
import { recordNote } from '../core/recording';
import type { Song, Track } from '../core/song';
import { noteRoute } from '../core/songPlayback';
import { gridOf } from '../core/timeline';
import { useLatest } from './hooks';
import { getSettings, setSettings, useSettings } from './settings';
import type { SongEdits } from './tracks/songEdits';

/** The state of recording, and its buttons. */
export interface Recording {
  /** The track that is played and recorded, if any. It is always the one on show. */
  armed: string | null;
  recording: boolean;
  /** Starts recording the track on show, with the song if it does not play yet, or ends the recording. */
  toggle(): void;
  /** Arms a track and shows it, or disarms it. */
  arm(trackId: string): void;
}

/** Recording into the track on show. show: shows another track; flash: says something for a moment. */
export function useRecording({ engine, song, track, edits, show, flash }: {
  engine: Engine; song: Song; track: Track; edits: SongEdits; show(trackId: string): void; flash(text: string): void;
}): Recording {
  const { recorder, transport } = engine;
  const { armed, recording } = useSyncExternalStore(recorder.subscribe, recorder.state);
  const { recordSnap, metronome } = useSettings();
  useEffect(() => recorder.setGrid(gridOf(recordSnap, song.beatsPerBar)), [recorder, recordSnap, song.beatsPerBar]);
  useEffect(() => engine.setMetronome(metronome), [engine, metronome]);

  // What is played goes to the instrument on show, so the arm goes with it; a track that is off cannot be played
  const off = !!track.off;
  useEffect(() => { if (recorder.state().armed) recorder.arm(off ? null : track.id); }, [recorder, track.id, off]);

  // One recording is one undo step, made when its first note is complete
  const latest = useLatest({ song, track, edits, show, flash });
  const take = useRef({ n: 0, clips: [] as string[] });
  useEffect(() => recorder.onNotes(r => {
    const { begin, set } = latest.current.edits;
    if (r.take !== take.current.n) { take.current = { n: r.take, clips: [] }; begin(); }
    for (const note of r.notes) {
      const own = take.current.clips, id = uid('clip');
      set(s => recordNote(s, r.trackId, note, own, id));
      take.current.clips = [...own, id];
    }
  }), [recorder, latest]);

  return useMemo(() => ({
    armed, recording,
    arm: id => {
      if (recorder.state().armed === id) { recorder.arm(null); return; }
      recorder.arm(id);
      latest.current.show(id);
    },
    toggle: () => {
      if (recorder.state().recording) { recorder.stop(); return; }
      const { track: t, song: s, flash: say } = latest.current;
      if (t.off) { say('This track is off. Switch on Enabled to record on it.'); return; }
      if (!noteRoute(t.instrument).names.length) { say('This instrument takes no notes. Add KEYS, or TRACK IN with its V/Oct and Gate patched, to record.'); return; }
      recorder.arm(t.id);
      recorder.start();
      // Recording also ends a pause, as Play does
      engine.setOn(true);
      setSettings({ paused: false });
      transport.play(getSettings().metronome ? s.beatsPerBar : 0);
    },
  }), [armed, recording, recorder, transport, engine, latest]);
}
