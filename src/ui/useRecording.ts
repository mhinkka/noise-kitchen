// Arming a track and recording it: what the record buttons do, and writing the recorded notes, wheels, knobs and microphone takes into the song.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Engine } from '../audio/Engine';
import { isAudioClip } from '../core/audioClips';
import { isOn, offBy } from '../core/groups';
import { putSlot, removeSlots, slotOf, slotPlace, takesSlots } from '../core/launchGrid';
import { uid } from '../core/patch';
import type { BeatRange, Passage } from '../core/passage';
import { leadInFrom, notesOut, punchRange, takesOut } from '../core/punch';
import { recordLine } from '../core/recordedLine';
import { recordedSnap, recordLane, recordNote } from '../core/recording';
import { recordedClips } from '../core/recordedTake';
import { endSlotTake, OPEN_END, putSlotTake, recordInSlot, recordLaneInSlot, type SlotTake } from '../core/slotRecording';
import { NoteRounds, recordedInto, withoutNotes } from '../core/noteRounds';
import { choiceCount, takeCount, takeNow } from '../core/takeChoices';
import { putTake } from '../core/takePicking';
import { micErrorText } from '../audio/microphone';
import { RESTED } from '../audio/noteRecorder';
import type { HeardStart } from '../audio/soundListener';
import { keepTake } from './tracks/audioTakes';
import { LiveClips } from './tracks/liveClips';
import { localId, makeClip, trackName, type Song, type Track } from '../core/song';
import { noteRoute, runsOnNotes } from '../core/songPlayback';
import { barAt } from '../core/bars';
import { gridOf, type Snap } from '../core/timeline';
import { useLatest } from './hooks';
import { useMicTrouble } from './micPermission';
import { metronomeWhen } from './metronomeWhen';
import { getSettings, useSettings } from './settings';
import { soundOn } from './soundOn';
import type { SongEdits } from './tracks/songEdits';

/** A stretch of the song being recorded anew. old: whether the notes it had are still in the song; hush: which of the track's clips are not to be heard there. */
interface Punch { trackId: string; range: BeatRange; old: boolean; hush: 'notes' | 'takes' | null }

/** A place of the grid that is recorded into. fresh: its clip is a new one, which the next press ends; range: the beats of the song it takes up, up to Infinity until it is ended. */
interface SlotPunch extends SlotTake { sceneId: string; fresh: boolean; range: BeatRange }

/** The state of recording, and its buttons. */
export interface Recording {
  /** The track that is played and recorded, if any. It is always the one on show. */
  armed: string | null;
  recording: boolean;
  /** Whether a recording starts by itself with the first note or sound (the setting recordAuto). */
  listening: boolean;
  /** Starts recording the track on show, with the song if it does not play yet, or ends the recording. */
  toggle(): void;
  /** Plays a passage from its start and records it into a clip of the track on show. It ends with the passage. */
  passage(p: Passage, clipId: string): void;
  /** The song as it is to be played: while a stretch of it is recorded anew, without what the track played there before. */
  heard: Song;
  /** Arms a track and shows it, or disarms it. */
  arm(trackId: string): void;
  /** A press on a place of the grid of clips to launch: starts or stops the clip there, or, in an empty place of the armed track, records a new one, which another press ends. */
  launch(trackId: string, sceneId: string): void;
  /** What is being recorded onto the timeline, to show it as it grows. */
  live: LiveClips | null;
  /** The place of the grid where a new clip is being recorded. */
  newSlot: { trackId: string; sceneId: string } | null;
  /** Has recorded notes snap as the cells of the drum editor do, from when it opens until it closes (undefined). Stays the same function. */
  snapToCells(snap: Snap | undefined): void;
}

/** Recording into the track on show. show: shows another track; flash: says something for a moment. */
export function useRecording({ engine, song, track, edits, show, flash }: {
  engine: Engine; song: Song; track: Track; edits: SongEdits; show(trackId: string): void; flash(text: string): void;
}): Recording {
  const { recorder, transport } = engine;
  const { armed, recording } = useSyncExternalStore(recorder.subscribe, recorder.state);
  const { recordSnap, recordKnobs, recordAuto, takeShift } = useSettings(), when = metronomeWhen(useSettings());
  useEffect(() => engine.setTakeShift(takeShift / 1000), [engine, takeShift]);
  const { beatsPerBar, meters } = song;
  const [cells, snapToCells] = useState<Snap>(), snap = recordedSnap(recordSnap, cells);
  useEffect(() => recorder.setGrid(gridOf(snap, { beatsPerBar, meters })), [recorder, snap, beatsPerBar, meters]);
  useEffect(() => engine.setMetronome(when), [engine, when]);

  useEffect(() => engine.knobs.setOn(recordKnobs), [engine, recordKnobs]);

  // What is played goes to the instrument on show, so the arm goes with it; a track that is off, or in a group that is, cannot be played
  const off = !isOn(song, track);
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
  // Recording into a clip of the grid, likewise; and what waits for the engine to have the song with it
  const [slot, showSlot] = useState<SlotPunch | null>(null), slotting = useRef<SlotPunch | null>(null), waiting = useRef<(() => void) | null>(null);
  const setSlot = useCallback((p: SlotPunch | null) => { slotting.current = p; showSlot(p); }, []);
  /** The clip of the grid that a take from the microphone is for. */
  const micSlot = useRef<SlotPunch | null>(null);
  useEffect(() => {
    const go = waiting.current;
    waiting.current = null;
    if (go) queueMicrotask(go); // after the effects of this render, one of which gives the engine the song
  }, [song]);
  // Notes recorded as new takes (the setting recordTakes), and what is not to be heard meanwhile
  const rounds = useRef<NoteRounds | null>(null), [hushed, setHushed] = useState<{ trackId: string; range?: BeatRange } | null>(null);
  const inTake = useCallback((n: number) => {
    if (n === take.current.n) return;
    take.current = { n, clips: [] };
    latest.current.edits.begin(punching.current ? 'Punched in' : 'Recorded');
  }, [latest]);
  /** The takes to tell of once the song has them. soon: it gets them with the next render only. */
  const telling = useRef<{ made: NoteRounds; soon: boolean } | null>(null);
  /** Lays the takes just recorded over what was there, in the same undo step. */
  const endTakes = useCallback(() => {
    const made = rounds.current, last = made?.finish(engine.recorder.round);
    rounds.current = null;
    if (made && last) {
      inTake(engine.recorder.takes);
      latest.current.edits.set(last);
    }
    telling.current = made?.takes.length ? { made, soon: !!last } : null;
  }, [engine, latest, inTake]);
  /** Before a recording on the timeline starts: whether notes add to those there, or become a take. With knobs recorded, those there are heard until a note is played. */
  const beginTakes = useCallback((range?: BeatRange, clipId?: string) => {
    endTakes(); // of a recording that this one follows at once
    const { song: s, track: t } = latest.current, { recordTakes, recordKnobs: knobs } = getSettings();
    rounds.current = recordTakes && !t.mic ? new NoteRounds(t.id, range, clipId === undefined ? undefined : recordedInto(s, t.id, clipId)) : null;
    setHushed(rounds.current && !knobs ? { trackId: t.id, range } : null);
  }, [latest, endTakes]);
  // The recording of a stretch ends by itself, and the microphone's with it
  useEffect(() => {
    if (recording) return;
    engine.takes.stop();
    endTakes();
    const p = slotting.current;
    if (!p || waiting.current) return;
    setSlot(null);
    if (!p.fresh || p.range.to < Infinity) return;
    // The song was stopped before the clip was ended: it is as long as what is in it. The microphone's comes in a moment
    const mic = micSlot.current === p, played = engine.transport.launcher.performance()?.to ?? p.from;
    if (mic) p.range.to = Math.max(p.from + barAt(latest.current.song, 0).length, played);
    latest.current.edits.set(s => (mic ? endSlotTake(s, p, p.range.to - p.from) : slotPlace(s, p.clipId)?.clip.notes.length ? endSlotTake(s, p) : removeSlots(s, [p.clipId])));
  }, [engine, recording, latest, setSlot, endTakes]);
  useEffect(() => {
    const t = telling.current;
    if (!t || recording) return;
    if (t.soon) { t.soon = false; return; }
    telling.current = null;
    const clips = song.tracks.find(x => x.id === t.made.trackId)?.clips.filter(c => t.made.takes.includes(c.takes?.id ?? '')) ?? [], most = clips.sort((a, b) => takeCount(b) - takeCount(a))[0];
    if (most && takeCount(most) > 1) latest.current.flash(`What you played is a new take, and what was here is kept under it. Click ${takeNow(most) + 1}/${takeCount(most)} on the clip to switch between them.`);
  }, [song, recording, latest]);
  useEffect(() => engine.knobs.onMovement(m => {
    if (slotting.current?.trackId === m.trackId) return; // a clip of the grid has no place for the lines of knobs
    inTake(m.take);
    latest.current.edits.set(s => recordLine(s, m.trackId, { module: localId(m.module), param: m.param }, m.pd, m.own, m.points));
  }), [engine, inTake, latest]);
  useEffect(() => recorder.onNotes(r => {
    const { set } = latest.current.edits, grid = slotting.current;
    if (grid) {
      if (!grid.fresh) inTake(r.take);
      for (const note of r.notes) set(s => recordInSlot(s, grid, note));
      return;
    }
    inTake(r.take);
    const asTakes = rounds.current;
    if (asTakes) {
      setHushed(h => h ?? { trackId: asTakes.trackId, range: asTakes.range });
      r.notes.forEach((note, i) => set(asTakes.note(note, r.rounds[i])));
      return;
    }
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
    const grid = slotting.current, asTakes = rounds.current;
    if (asTakes && !grid) {
      const write = asTakes.lane(r, r.round);
      if (write) { inTake(r.take); latest.current.edits.set(write); }
      return;
    }
    if (!grid?.fresh) inTake(r.take);
    if (grid) { latest.current.edits.set(s => recordLaneInSlot(s, grid, r.kind, r.from, r.points)); return; }
    const own = take.current.clips, id = uid('clip');
    latest.current.edits.set(s => recordLane(s, r.trackId, r.kind, r.from, r.points, own, id, into.current));
    take.current.clips = [...own, id];
  }), [recorder, inTake, latest]);

  // A take from the microphone is kept in the browser and written in as an audio clip, one undo step of its own
  useEffect(() => engine.takes.onTake(async t => {
    const { song: s, flash: say, edits: e } = latest.current, tr = s.tracks.find(x => x.id === t.trackId), grid = micSlot.current;
    micSlot.current = null;
    try {
      const kept = await keepTake(engine.ctx, `${tr ? trackName(tr) : 'Take'} take`, t.wav);
      if (grid) {
        e.set(x => putSlotTake(x, grid, { sample: kept.sample, secs: kept.secs }, grid.range));
        // It is heard as soon as it is there, in the round that plays
        waiting.current = () => { const { launcher } = engine.transport; if (transport.playing) launcher.again(grid.trackId, { at: launcher.placeNow().at, start: grid.range.to }); };
        if (kept.warning) say(kept.warning);
        return;
      }
      const clips = recordedClips(s, { ...t, secs: kept.secs }, kept.sample), put = (x: Song) => putTake(x, t.trackId, clips);
      const ids = clips.map(c => c.id), takes = Math.max(...put(s).tracks.flatMap(x => x.clips.filter(c => c.audio && ids.includes(c.id)).map(c => choiceCount(c.audio!))));
      e.change(put, `Recorded a take on “${tr ? trackName(tr) : 'a track'}”`);
      say(t.full ? 'The take was as long as a recording can be, so it stopped there.' : kept.warning ?? (takes > 1 ? `The new recording plays, and what was here is kept under it. Click ${takes}/${takes} on the clip to switch between them. Deleting the clip deletes only the one that plays.` : 'The take is on the track. Drag it to move it, and its edges to trim it.'));
    } catch (err) {
      say(err instanceof Error ? err.message : 'The take could not be kept.');
    }
  }), [engine, transport, latest]);

  /** Opens the microphone for a take on the track on show, then calls go; says why if it cannot. */
  const withMic = useCallback((go: () => void) => {
    const t = latest.current.track;
    if (!t.mic) { go(); return; }
    engine.takes.open().then(go, (err: unknown) => latest.current.flash(err instanceof Error && !(err instanceof DOMException) ? err.message : micErrorText(err)));
  }, [engine, latest]);

  const { ready, countIn } = useMemo(() => ({
    /** Gets the track on show ready to be recorded, or says why it cannot be. */
    ready: () => {
      const { song: s, track: t, flash: say } = latest.current, isOff = offBy(s, t);
      if (isOff) { say(`${isOff === t ? 'This track is' : `The group “${trackName(isOff)}” is`} off. Press ${isOff === t ? '' : 'its '}ON button to record on ${isOff === t ? 'it' : 'this track'}.`); return false; }
      if (!t.mic && !getSettings().recordKnobs && !noteRoute(t.instrument).names.length && !runsOnNotes(t.instrument)) { say('This instrument takes no notes. Add KEYS, or TRACK IN with its V/Oct and Gate patched, to record.'); return false; }
      recorder.arm(t.id);
      soundOn(engine);
      return true;
    },
    /** How many beats are counted in: a bar or two, as long as the one where the recording starts. */
    countIn: () => { const { countIn: on, countInBars } = getSettings(); return on ? countInBars * barAt(latest.current.song, engine.transport.position()).length : 0; },
  }), [engine, recorder, latest]);

  // With Start automatically on, a recording starts by itself with the first note played or sound heard, whether the song plays or not
  const ctx = useSyncExternalStore(engine.subscribe, () => engine.ctx), noMic = useMicTrouble(), waits = armed === track.id && recordAuto && !recording && !off;
  const hears = waits && micArmed && !noMic, listening = waits && (hears || !track.mic);
  const toggleNow = useRef<() => void>(() => {});
  /** Starts it, and says whether it could. begun: when it was heard to begin; sound: what the microphone heard until now. */
  const beginBySelf = useCallback((begun: number | undefined, sound?: HeardStart): boolean => {
    const { launcher } = transport, { track: t } = latest.current;
    // A passage has a record button of its own, and a clip of the grid that plays takes notes only
    if (transport.passage || (sound && launcher.active) || !ready()) return false;
    if (launcher.active) { toggleNow.current(); return true; }
    const join = transport.playing ? undefined : sound?.join ?? (begun === undefined ? undefined : engine.listener.join(begun));
    setPunch(null);
    into.current = undefined;
    beginTakes();
    recorder.start(undefined, join?.beatAt);
    if (t.mic) engine.takes.begin(t.id, undefined, sound?.heard);
    if (join) transport.playAlong(join.beatAt);
    return true;
  }, [engine, recorder, transport, ready, latest, setPunch, beginTakes]);
  useEffect(() => (waits ? recorder.awaitNote(t => void beginBySelf(t)) : undefined), [waits, recorder, beginBySelf]);
  useEffect(() => {
    if (!hears) return;
    let over = false, stop: (() => void) | undefined;
    engine.takes.open().then(() => {
      if (over) { if (recorder.state().armed !== latest.current.track.id || !latest.current.track.mic) engine.takes.close(); return; }
      stop = engine.listener.listen(recorder.takes ? RESTED : 0.5, sound => beginBySelf(undefined, sound));
    }, (err: unknown) => { if (!over) latest.current.flash(micErrorText(err)); });
    return () => { over = true; stop?.(); };
  }, [hears, ctx, track.id, engine, recorder, latest, beginBySelf]);

  // Where the song is moved to while it is recorded, notes go into another clip
  useEffect(() => { let last = transport.lastJump; return transport.subscribe(() => { if (transport.lastJump !== last) { last = transport.lastJump; take.current.clips = []; rounds.current?.moved(); } }); }, [transport]);
  const inGrid = !!slot, [live, setLive] = useState<LiveClips | null>(null);
  useEffect(() => {
    if (!recording || !armed || inGrid) return;
    setLive(new LiveClips(engine, armed, () => (rounds.current && !rounds.current.inside ? { clips: rounds.current.open, apart: true } : { clips: rounds.current?.open ?? take.current.clips, into: into.current })));
    return () => setLive(null);
  }, [engine, recording, armed, inGrid]);

  const heard = useMemo(() => {
    if (hushed && recording && !slot) return withoutNotes(song, hushed.trackId, hushed.range);
    if (!punch?.hush || !recording) return song;
    if (punch.hush === 'takes') return takesOut(song, punch.trackId, punch.range);
    return punch.old ? notesOut(song, punch.trackId, punch.range) : song;
  }, [song, punch, recording, hushed, slot]);

  const { record, end } = useMemo(() => ({
    /** Records a new clip into an empty place of the grid, from the next bar on, or after a count-in if nothing plays. */
    record: (trackId: string, sceneId: string) => {
      if (recorder.state().recording) { latest.current.flash('End the recording first: press the clip that is being recorded, or Record.'); return; }
      if (!ready()) return;
      withMic(() => {
        const { launcher } = transport, clip = { ...makeClip(0, OPEN_END), notes: [] };
        if (transport.passage) transport.stop();
        waiting.current = () => {
          const at = transport.playing ? launcher.placeNow().start : transport.atEnd ? 0 : barAt(latest.current.song, transport.position() + 1e-6).start;
          const range = { from: at, to: Infinity }, p: SlotPunch = { trackId, sceneId, clipId: clip.id, from: at, fresh: true, range };
          setPunch(null);
          setSlot(p);
          recorder.start({ ...range });
          if (latest.current.track.mic) { micSlot.current = p; engine.takes.begin(trackId, range); }
          launcher.clip(trackId, sceneId, countIn());
        };
        latest.current.edits.begin('Recorded a clip in the grid');
        latest.current.edits.set(s => putSlot(s, trackId, sceneId, clip));
      });
    },
    /** Ends the new clip that is being recorded, at the next bar: it plays from there, over and over. One that has not begun yet is given up. */
    end: (p: SlotPunch) => {
      const { launcher } = transport, { at } = launcher.placeNow(), { edits: e } = latest.current;
      if (at <= p.from + 1e-6) {
        micSlot.current = null;
        setSlot(null);
        launcher.clip(p.trackId, p.sceneId); // which waits, and is taken back
        recorder.stop();
        e.set(s => removeSlots(s, [p.clipId]));
        return;
      }
      p.range.to = at; // the microphone's take ends there too
      recorder.until(at);
      e.set(s => endSlotTake(s, p, at - p.from));
      launcher.again(p.trackId, { at, start: at });
    },
  }), [engine, recorder, transport, ready, withMic, countIn, latest, setPunch, setSlot]);

  const newSlot = useMemo(() => (slot?.fresh ? { trackId: slot.trackId, sceneId: slot.sceneId } : null), [slot]);
  const all: Recording = useMemo(() => ({
    armed, recording, listening, live, heard, newSlot, snapToCells,
    launch: (trackId, sceneId) => {
      const p = slotting.current, { song: s } = latest.current, t = s.tracks.find(x => x.id === trackId);
      if (p?.fresh && p.trackId === trackId && p.sceneId === sceneId) { if (p.range.to === Infinity) end(p); return; }
      if (t && takesSlots(t) && recorder.state().armed === trackId && !slotOf(s, trackId, sceneId)) { record(trackId, sceneId); return; }
      soundOn(engine);
      transport.launcher.clip(trackId, sceneId);
    },
    arm: id => {
      if (recorder.state().armed === id) { recorder.arm(null); return; }
      recorder.arm(id);
      latest.current.show(id);
    },
    toggle: () => {
      if (recorder.state().recording) {
        if (slotting.current?.fresh) { if (slotting.current.range.to === Infinity) end(slotting.current); return; }
        recorder.stop();
        engine.takes.stop();
        return;
      }
      // While the track plays a clip of the grid, what is played goes into that, round after round
      const { launcher } = transport, now = transport.playing ? launcher.state().tracks[latest.current.track.id]?.now : undefined, playing = now?.scene ? slotOf(latest.current.song, latest.current.track.id, now.scene) : undefined;
      if (now?.scene && playing) {
        if (isAudioClip(playing) || latest.current.track.mic) { latest.current.flash('A recording cannot be recorded into. Press an empty place of the grid to record another.'); return; }
        if (!ready()) return;
        setPunch(null);
        setSlot({ trackId: latest.current.track.id, sceneId: now.scene, clipId: playing.id, from: now.start, fresh: false, range: { from: now.start, to: Infinity } });
        recorder.start();
        return;
      }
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
        beginTakes(range);
        const apart = !!rounds.current;
        setPunch(range ? { trackId: t.id, range, old: !t.mic && !apart, hush: t.mic ? 'takes' : knobs || apart ? null : 'notes' } : null);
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
        // The passage first, as playing one stops whatever played, and a recording with it
        transport.playPassage(p, countIn());
        into.current = clipId;
        beginTakes(p, clipId);
        recorder.start(p);
        if (latest.current.track.mic) engine.takes.begin(latest.current.track.id, p);
      });
    },
  }), [armed, recording, listening, live, heard, newSlot, recorder, transport, ready, countIn, latest, engine, withMic, setPunch, setSlot, beginTakes, record, end]);
  useEffect(() => { toggleNow.current = all.toggle; }, [all]);
  return all;
}
