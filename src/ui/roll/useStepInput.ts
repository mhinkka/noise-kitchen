// Step input in the piano roll: listens to what is played on the track, from any keyboard, and writes it at a place that moves on by itself.
import { useEffect, useRef, useState } from 'react';
import type { Engine } from '../../audio/Engine';
import type { Clip } from '../../core/song';
import { snapDown, stepAt, type Grid } from '../../core/timeline';
import { notesLabel } from '../../core/undoLabels';
import { hasRoom, stepBack, stepLength, stepOn, writeStep } from '../../core/stepInput';
import { useLatest } from '../hooks';
import type { NotesControls } from './useNotes';

/** Where step input writes, and whether it is on. */
export interface StepPlace {
  on: boolean;
  /** Where the next step is written, in beats of the clip, and how long it is. */
  at: number;
  step: number;
  /** Whether the place is at the end of the clip, where nothing can be written. */
  full: boolean;
  /** Switches it on, at a beat of the clip, or off. */
  toggle(beat: number): void;
  /** Puts the place on the step a beat is in. */
  place(beat: number): void;
  /** Puts the place at a beat as it is, within the clip. */
  goTo(beat: number): void;
}

/** Keeps the place in a clip. It is apart from useStepInput as the grid moves it too, which the notes are written on. */
export function useStepPlace(clip: Clip, grid: Grid): StepPlace {
  const [on, setOn] = useState(false), [wanted, goTo] = useState(0);
  const at = stepOn(clip, wanted, 0); // the clip may have become shorter since
  const place = (beat: number) => goTo(stepOn(clip, snapDown(clip.start + beat, grid) - clip.start, 0));
  return { on, at, step: stepLength(stepAt(clip.start + at, grid)), full: !hasRoom(clip, at), place, goTo, toggle: beat => { if (!on) place(beat); setOn(!on); } };
}

/** What steers step input besides playing: a step on, a step back, and the keys that do so. */
export interface StepControls {
  /** A rest, or a longer note while keys are held. */
  rest(): void;
  back(): void;
  /** Takes → as a rest, ← as back, Backspace as back and take out, and Esc to end. Returns whether it took the key. */
  key(e: React.KeyboardEvent): boolean;
}

/**
 * Writes what is played at the place, while it is on. It counts when all keys are up, so that a chord is written as one. */
export function useStepInput(engine: Engine, trackId: string, clip: Clip, place: StepPlace, notes: NotesControls): StepControls {
  const now = useLatest({ clip, place, notes }), { on, at, step } = place;
  /** The keys pressed since all were up, with their velocities, and how many steps they are held for. */
  const played = useRef(new Map<number, number>()), steps = useRef(1);

  useEffect(() => {
    if (!on) return;
    const keys = played.current, { held } = engine;
    const forget = () => { keys.clear(); steps.current = 1; };
    const stop = held.subscribe(() => {
      // A recording writes what is played itself
      if (engine.recorder.state().recording) { forget(); return; }
      const down = held.of(trackId);
      for (const pitch of down) if (!keys.has(pitch)) keys.set(pitch, held.velocityOf(trackId, pitch));
      if (down.size || !keys.size) return;
      const { clip, place, notes } = now.current, change = writeStep(clip, place.at, keys, place.step, steps.current);
      forget();
      if (!change.into.length) return;
      notes.put(change.out, change.into, notesLabel('Stepped in', change.into.length));
      place.goTo(change.at);
    });
    return () => { stop(); forget(); };
  }, [on, engine, trackId, now]);

  const rest = () => { if (played.current.size) steps.current++; else place.goTo(stepOn(clip, at, step)); };
  const back = () => place.goTo(stepOn(clip, at, -step));
  const key = (e: React.KeyboardEvent) => {
    if (!on || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || (e.target as HTMLElement).closest('input,select,textarea,[role=menu]')) return false;
    if (e.key === 'Escape') place.toggle(at);
    else if (e.key === 'ArrowRight') rest();
    else if (e.key === 'ArrowLeft') back();
    else if (e.key === 'Backspace') {
      const back = stepBack(clip, at, step);
      notes.put(back.out, [], notesLabel('Removed', back.out.length));
      place.goTo(back.at);
    } else return false;
    return true;
  };
  return { rest, back, key };
}
