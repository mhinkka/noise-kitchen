// Fitting a recording to the song's tempo: the little box that asks how many beats it has, with a guess, and the mark on the clips that do
// not play as they were recorded. The rules are in core/audioTime.ts and core/loopTempo.ts; audio/fittedTakes.ts makes the sound.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { fittedTakes } from '../../audio/fittedTakes';
import { sampleName } from '../../audio/samples';
import { isAudioClip, type AudioTake } from '../../core/audioClips';
import { MAX_SPEED, MIN_SPEED, shownOf, speedAt, SPEEDS_TEXT, withBpm } from '../../core/audioTime';
import { takeMarks } from '../../core/audioTurn';
import { barAt } from '../../core/bars';
import { bpmOf, guessBeats } from '../../core/loopTempo';
import { putClip, type Song } from '../../core/song';
import { tempoAt } from '../../core/songTime';
import { placedClips, sameRecording } from '../../core/timeline';
import { ModuleMenu } from '../moduleMenu';
import type { SongEdits } from './songEdits';

/** A number with at most two decimals. */
const short = (n: number) => String(Math.round(n * 100) / 100);

/** What was done to a recording, on its clip: the tempo it was played at if it is fitted, how far it is transposed, and that it plays backwards; or that its sound is being made, while it is silent. */
export function FitMark({ take }: { take: AudioTake }) {
  const busy = useSyncExternalStore(fittedTakes.subscribe, () => fittedTakes.busy(take.sample));
  const marks = takeMarks(take);
  return marks ? <span className="tl-fit" aria-hidden="true">{busy ? 'Working…' : marks}</span> : null;
}

/** The box, for the clip with this id, or for all selected that play the same recording if it is one of them. */
export function FitMenu({ x, y, clipId, song, selected, edits, onClose }: {
  x: number; y: number; clipId: string; song: Song; selected: readonly string[]; edits: SongEdits; onClose(): void;
}) {
  const clip = placedClips(song, [clipId])[0]?.clip, take = clip && isAudioClip(clip) ? clip.audio : undefined, shown = clip && shownOf(clip, song);
  const field = useRef<HTMLInputElement>(null);
  const [guess] = useState(() => {
    if (!take || !shown) return { beats: 1, bpm: song.bpm };
    return shown.bpm ? { beats: (shown.secs * shown.bpm) / 60, bpm: shown.bpm } : guessBeats(shown.secs, tempoAt(song, shown.from), barAt(song, shown.from).length, sampleName(take.sample));
  });
  const [text, setText] = useState(short(guess.beats));
  useEffect(() => {
    // After the menu, which gives the keyboard to its first entry
    const t = requestAnimationFrame(() => { field.current?.focus(); field.current?.select(); });
    return () => cancelAnimationFrame(t);
  }, []);
  if (!clip || !take || !shown) return null;
  const beats = Number(text), here = tempoAt(song, shown.from);
  // Left as it was guessed, the tempo is the one from the recording's name to the last digit
  const bpm = text === short(guess.beats) ? guess.bpm : bpmOf(beats, shown.secs), speed = speedAt(song, shown.from, bpm);
  const right = beats > 0 && speed >= MIN_SPEED - 1e-6 && speed <= MAX_SPEED + 1e-6;
  const fit = (to: number | undefined) => {
    const ids = sameRecording(song, clip, selected).map(p => p.clip.id);
    edits.change(s => placedClips(s, ids).reduce((z, p) => putClip(z, p.trackId, withBpm(p.clip, to, song)), s), to ? 'Fitted a recording to the tempo' : 'Gave a recording its own speed back');
  };
  return (
    <ModuleMenu x={x} y={y} title="Fit to the song’s tempo" onClose={onClose} onPick={a => fit(a === 'own' ? undefined : a === 'now' ? here : bpm)}
      items={[
        { act: 'fit', label: 'Fit it', keys: 'Enter', disabled: !right },
        ...(take.bpm ? [{ act: 'own', label: 'Give it its own speed back', sep: true }]
          : [{ act: 'now', label: `It is in time now, at ${short(here)} bpm`, sep: true, tip: 'For what was recorded along with the song, however long it is: it stays as it is now, and follows the tempo from here on.' }]),
      ]}>
      <label className="tl-numberfield">This is
        <input ref={field} type="number" min={0.25} step={1} value={text} aria-label={take.rounds ? 'Beats in the round' : 'Beats in the recording'} aria-describedby="tl-fit-about"
          onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (right) { fit(bpm); onClose(); } } }} />
        beats
      </label>
      <p id="tl-fit-about" className={'tl-fitabout' + (right ? '' : ' wrong')} role="status">
        {!(beats > 0) ? 'How many beats does the clip hold?'
          : right ? `Played at ${short(bpm)} bpm, it goes at ${Math.round(speed * 100)} % of its speed here.`
            : `That makes ${short(bpm)} bpm, which is too far from ${short(here)}: a recording can go ${SPEEDS_TEXT}.`}
      </p>
    </ModuleMenu>
  );
}
