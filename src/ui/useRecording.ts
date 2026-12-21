// Arming a track and recording it: what the record buttons do, and writing the recorded notes and knobs into the song.
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { Engine } from '../audio/Engine';
import { uid } from '../core/patch';
import type { Passage } from '../core/passage';
import { recordLine } from '../core/recordedLine';
import { recordNote } from '../core/recording';
import { localId, type Song, type Track } from '../core/song';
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
  /** Plays a passage from its start and records it into a clip of the track on show. It ends with the passage. */
  passage(p: Passage, clipId: string): void;
  /** Arms a track and shows it, or disarms it. */
  arm(trackId: string): void;
}

/** Recording into the track on show. show: shows another track; flash: says something for a moment. */
export function useRecording({ engine, song, track, edits, show, flash }: {
  engine: Engine; song: Song; track: Track; edits: SongEdits; show(trackId: string): void; flash(text: string): void;
}): Recording {
  const { recorder, transport } = engine;
  const { armed, recording } = useSyncExternalStore(recorder.subscribe, recorder.state);
  const { recordSnap, metronome, recordKnobs } = useSettings();
  useEffect(() => recorder.setGrid(gridOf(recordSnap, song.beatsPerBar)), [recorder, recordSnap, song.beatsPerBar]);
  useEffect(() => engine.setMetronome(metronome), [engine, metronome]);

  useEffect(() => engine.knobs.setOn(recordKnobs), [engine, recordKnobs]);

  // What is played goes to the instrument on show, so the arm goes with it; a track that is off cannot be played
  const off = !!track.off;
  useEffect(() => { if (recorder.state().armed) recorder.arm(off ? null : track.id); }, [recorder, track.id, off]);

  // One recording is one undo step, notes and knobs together, made when the first of them is complete
  const latest = useLatest({ song, track, edits, show, flash });
  /** The clip that a passage is recorded into. */
  const into = useRef<string>();
  const take = useRef({ n: 0, clips: [] as string[] });
  const inTake = useCallback((n: number) => {
    if (n === take.current.n) return;
    take.current = { n, clips: [] };
    latest.current.edits.begin();
  }, [latest]);
  useEffect(() => engine.knobs.onMovement(m => {
    inTake(m.take);
    latest.current.edits.set(s => recordLine(s, m.trackId, { module: localId(m.module), param: m.param }, m.pd, m.own, m.points));
  }), [engine, inTake, latest]);
  useEffect(() => recorder.onNotes(r => {
    const { set } = latest.current.edits;
    inTake(r.take);
    for (const note of r.notes) {
      const own = take.current.clips, id = uid('clip');
      set(s => recordNote(s, r.trackId, note, own, id, into.current));
      take.current.clips = [...own, id];
    }
  }), [recorder, inTake, latest]);

  const { ready, countIn } = useMemo(() => ({
    /** Gets the track on show ready to be recorded, or says why it cannot be. */
    ready: () => {
      const { track: t, flash: say } = latest.current;
      if (t.off) { say('This track is off. Switch on Enabled to record on it.'); return false; }
      if (!getSettings().recordKnobs && !noteRoute(t.instrument).names.length) { say('This instrument takes no notes. Add KEYS, or TRACK IN with its V/Oct and Gate patched, to record.'); return false; }
      recorder.arm(t.id);
      // Recording also ends a pause, as Play does
      engine.setOn(true);
      setSettings({ paused: false });
      return true;
    },
    /** How many beats are counted in. */
    countIn: () => (getSettings().metronome ? latest.current.song.beatsPerBar : 0),
  }), [engine, recorder, latest]);

  return useMemo(() => ({
    armed, recording,
    arm: id => {
      if (recorder.state().armed === id) { recorder.arm(null); return; }
      recorder.arm(id);
      latest.current.show(id);
    },
    toggle: () => {
      if (recorder.state().recording) { recorder.stop(); return; }
      if (!ready()) return;
      if (transport.passage) transport.stop(); // the song is recorded, from its own place
      into.current = undefined;
      recorder.start();
      transport.play(countIn());
    },
    passage: (p, clipId) => {
      if (!ready()) return;
      transport.stop(); // which also ends a recording of the song
      into.current = clipId;
      // The passage first, as playing one stops whatever played, and a recording with it
      transport.playPassage(p, countIn());
      recorder.start(p);
    },
  }), [armed, recording, recorder, transport, ready, countIn, latest]);
}
