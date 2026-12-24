// Arming a track and recording it: what the record buttons do, and writing the recorded notes, wheels, knobs and microphone takes into the song.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Engine } from '../audio/Engine';
import { uid } from '../core/patch';
import type { BeatRange, Passage } from '../core/passage';
import { leadInFrom, notesOut, punchRange, takesOut } from '../core/punch';
import { recordLine } from '../core/recordedLine';
import { recordLane, recordNote } from '../core/recording';
import { recordedClips } from '../core/recordedTake';
import { choiceCount } from '../core/takeChoices';
import { putTake } from '../core/takePicking';
import { micErrorText } from '../audio/microphone';
import { keepTake } from './tracks/audioTakes';
import { localId, trackName, type Song, type Track } from '../core/song';
import { noteRoute } from '../core/songPlayback';
import { barAt } from '../core/bars';
import { gridOf } from '../core/timeline';
import { useLatest } from './hooks';
import { getSettings, useSettings } from './settings';
import { soundOn } from './soundOn';
import type { SongEdits } from './tracks/songEdits';

/** A stretch of the song being recorded anew. old: whether the notes it had are still in the song; hush: which of the track's clips are not to be heard there. */
interface Punch { trackId: string; range: BeatRange; old: boolean; hush: 'notes' | 'takes' | null }

/** The state of recording, and its buttons. */
export interface Recording {
  /** The track that is played and recorded, if any. It is always the one on show. */
  armed: string | null;
  recording: boolean;
  /** Starts recording the track on show, with the song if it does not play yet, or ends the recording. */
  toggle(): void;
  /** Plays a passage from its start and records it into a clip of the track on show. It ends with the passage. */
  passage(p: Passage, clipId: string): void;
  /** The song as it is to be played: while a stretch of it is recorded anew, without what the track played there before. */
  heard: Song;
  /** Arms a track and shows it, or disarms it. */
  arm(trackId: string): void;
}

/** Recording into the track on show. show: shows another track; flash: says something for a moment. */
export function useRecording({ engine, song, track, edits, show, flash }: {
  engine: Engine; song: Song; track: Track; edits: SongEdits; show(trackId: string): void; flash(text: string): void;
}): Recording {
  const { recorder, transport } = engine;
  const { armed, recording } = useSyncExternalStore(recorder.subscribe, recorder.state);
  const { recordSnap, metronome, recordKnobs, takeShift } = useSettings();
  useEffect(() => engine.setTakeShift(takeShift / 1000), [engine, takeShift]);
  const { beatsPerBar, meters } = song;
  useEffect(() => recorder.setGrid(gridOf(recordSnap, { beatsPerBar, meters })), [recorder, recordSnap, beatsPerBar, meters]);
  useEffect(() => engine.setMetronome(metronome), [engine, metronome]);

  useEffect(() => engine.knobs.setOn(recordKnobs), [engine, recordKnobs]);

  // What is played goes to the instrument on show, so the arm goes with it; a track that is off cannot be played
  const off = !!track.off;
  useEffect(() => { if (recorder.state().armed) recorder.arm(off ? null : track.id); }, [recorder, track.id, off]);
  // The microphone is let go of once the armed track no longer records it, which the browser shows
  const micArmed = armed === track.id && !!track.mic;
  useEffect(() => { if (!micArmed) engine.takes.close(); }, [engine, micArmed]);
  useEffect(() => () => engine.takes.close(), [engine]);

  // One recording is one undo step, notes and knobs together, made when the first of them is complete
  const latest = useLatest({ song, track, edits, show, flash });
  /** The clip that a passage is recorded into. */
  const into = useRef<string>();
  const take = useRef({ n: 0, clips: [] as string[] });
  // The stretch being recorded: as state for what is heard, and at hand for what is written in between two renders
  const [punch, showPunch] = useState<Punch | null>(null), punching = useRef<Punch | null>(null);
  const setPunch = useCallback((p: Punch | null) => { punching.current = p; showPunch(p); }, []);
  const inTake = useCallback((n: number) => {
    if (n === take.current.n) return;
    take.current = { n, clips: [] };
    latest.current.edits.begin(punching.current ? 'Punched in' : 'Recorded');
  }, [latest]);
  // The recording of a stretch ends by itself, and the microphone's with it
  useEffect(() => { if (!recording) engine.takes.stop(); }, [engine, recording]);
  useEffect(() => engine.knobs.onMovement(m => {
    inTake(m.take);
    latest.current.edits.set(s => recordLine(s, m.trackId, { module: localId(m.module), param: m.param }, m.pd, m.own, m.points));
  }), [engine, inTake, latest]);
  useEffect(() => recorder.onNotes(r => {
    const { set } = latest.current.edits;
    inTake(r.take);
    const p = punching.current;
    if (p?.old) { // the first notes take the place of those before; the next rounds of a loop add to them
      set(s => notesOut(s, p.trackId, p.range));
      setPunch({ ...p, old: false });
    }
    for (const note of r.notes) {
      const own = take.current.clips, id = uid('clip');
      set(s => recordNote(s, r.trackId, note, own, id, into.current));
      take.current.clips = [...own, id];
    }
  }), [recorder, inTake, latest, setPunch]);

  // The wheels of a MIDI keyboard go into the lanes of the clips the notes go into, in the same undo step
  useEffect(() => recorder.onLanes(r => {
    inTake(r.take);
    const own = take.current.clips, id = uid('clip');
    latest.current.edits.set(s => recordLane(s, r.trackId, r.kind, r.from, r.points, own, id, into.current));
    take.current.clips = [...own, id];
  }), [recorder, inTake, latest]);

  // A take from the microphone is kept in the browser and written in as an audio clip, one undo step of its own
  useEffect(() => engine.takes.onTake(async t => {
    const { song: s, flash: say, edits: e } = latest.current, tr = s.tracks.find(x => x.id === t.trackId);
    try {
      const kept = await keepTake(engine.ctx, `${tr ? trackName(tr) : 'Take'} take`, t.wav);
      const clips = recordedClips(s, { ...t, secs: kept.secs }, kept.sample), put = (x: Song) => putTake(x, t.trackId, clips);
      const ids = clips.map(c => c.id), takes = Math.max(...put(s).tracks.flatMap(x => x.clips.filter(c => c.audio && ids.includes(c.id)).map(c => choiceCount(c.audio!))));
      e.change(put, `Recorded a take on “${tr ? trackName(tr) : 'a track'}”`);
      say(t.full ? 'The take was as long as a recording can be, so it stopped there.' : kept.warning ?? (takes > 1 ? `There are ${takes} takes here now. Click the number on the clip to choose one, or to pick the best parts of each.` : 'The take is on the track. Drag it to move it, and its edges to trim it.'));
    } catch (err) {
      say(err instanceof Error ? err.message : 'The take could not be kept.');
    }
  }), [engine, latest]);

  /** Opens the microphone for a take on the track on show, then calls go; says why if it cannot. */
  const withMic = useCallback((go: () => void) => {
    const t = latest.current.track;
    if (!t.mic) { go(); return; }
    engine.takes.open().then(go, (err: unknown) => latest.current.flash(err instanceof Error && !(err instanceof DOMException) ? err.message : micErrorText(err)));
  }, [engine, latest]);

  const { ready, countIn } = useMemo(() => ({
    /** Gets the track on show ready to be recorded, or says why it cannot be. */
    ready: () => {
      const { track: t, flash: say } = latest.current;
      if (t.off) { say('This track is off. Switch on Enabled to record on it.'); return false; }
      if (!t.mic && !getSettings().recordKnobs && !noteRoute(t.instrument).names.length) { say('This instrument takes no notes. Add KEYS, or TRACK IN with its V/Oct and Gate patched, to record.'); return false; }
      recorder.arm(t.id);
      soundOn(engine);
      return true;
    },
    /** How many beats are counted in: a bar as long as the one where the recording starts. */
    countIn: () => (getSettings().metronome ? barAt(latest.current.song, engine.transport.position()).length : 0),
  }), [engine, recorder, latest]);

  const heard = useMemo(() => {
    if (!punch?.hush || !recording) return song;
    if (punch.hush === 'takes') return takesOut(song, punch.trackId, punch.range);
    return punch.old ? notesOut(song, punch.trackId, punch.range) : song;
  }, [song, punch, recording]);

  return useMemo(() => ({
    armed, recording, heard,
    arm: id => {
      if (recorder.state().armed === id) { recorder.arm(null); return; }
      recorder.arm(id);
      latest.current.show(id);
    },
    toggle: () => {
      if (recorder.state().recording) { recorder.stop(); engine.takes.stop(); return; }
      const { punchIn, recordKnobs: knobs } = getSettings(), range = punchIn ? punchRange(latest.current.song) : undefined;
      if (punchIn && !range) { latest.current.flash('Mark the part to record first: drag on the strip above the bar numbers. Or switch off Punch in, in the menu beside Record.'); return; }
      if (!ready()) return;
      withMic(() => {
        if (transport.passage) transport.stop(); // the song is recorded, from its own place
        into.current = undefined;
        const { song: s, track: t } = latest.current, at = transport.position();
        let lead = 0;
        if (range) {
          // A song that plays towards the stretch, or in it, plays on
          if (!transport.playing || at >= range.to) transport.seek(leadInFrom(s, range));
          lead = range.from - transport.position();
        }
        // With knobs recorded, nothing says that notes will be played: those there are heard until then
        setPunch(range ? { trackId: t.id, range, old: !t.mic, hush: t.mic ? 'takes' : knobs ? null : 'notes' } : null);
        recorder.start(range);
        if (t.mic) engine.takes.begin(t.id, range);
        // The bars before a stretch are its count-in, where there are any
        const beats = countIn();
        transport.play(lead >= beats ? 0 : beats);
      });
    },
    passage: (p, clipId) => {
      if (!ready()) return;
      withMic(() => {
        transport.stop(); // which also ends a recording of the song
        setPunch(null);
        into.current = clipId;
        // The passage first, as playing one stops whatever played, and a recording with it
        transport.playPassage(p, countIn());
        recorder.start(p);
        if (latest.current.track.mic) engine.takes.begin(latest.current.track.id, p);
      });
    },
  }), [armed, recording, heard, recorder, transport, ready, countIn, latest, engine, withMic, setPunch]);
}
