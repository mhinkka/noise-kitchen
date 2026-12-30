// What the entries of a clip's menu do (clipMenu.ts), with the boxes some of them open: how loud, how many beats, which take. The timeline and the
// recording editor show the same menu, and both carry it out here.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Engine } from '../../audio/Engine';
import { GAIN_STEP_DB, gainDb, isAudioClip, MAX_GAIN_DB, MIN_GAIN_DB, wholeTake, withGain, withGainDb } from '../../core/audioClips';
import { MAX_SEMIS, withBack, withSemis } from '../../core/audioTurn';
import { withFades } from '../../core/clipFades';
import { changedKnobs, withoutKnobChanges } from '../../core/clipLines';
import { showClips } from '../../core/clipLook';
import { crossfadeOverlaps } from '../../core/clipOverlap';
import { loopSong, putClip, type Clip, type Song } from '../../core/song';
import { droppingTakes, stackTakes } from '../../core/takePicking';
import { withoutOthers } from '../../core/takeChoices';
import type { BounceWhat } from '../../core/bounce';
import { clearedLine, withoutLine } from '../../core/clipPainting';
import { joinsOf, wholeAgain } from '../../core/joinClips';
import { joinNotes } from '../../core/joinNotes';
import { planSlices } from '../../core/slices';
import { addedTrack } from '../../core/song';
import { knobKey } from '../../core/trackLines';
import { placedClips, spanOf } from '../../core/timeline';
import { hitsOfSamples } from '../../audio/soundAnalysis';
import type { AnalyseSubject } from '../analysis/subject';
import { useLatest } from '../hooks';
import { saveTakeFile } from './audioTakes';
import { BounceDialog } from './bounceDialog';
import { knobOfAct, lookLabel, lookOfAct, lineOfAct, isNotesOf } from './clipMenu';
import { FitMenu } from './fitMenu';
import { pickFollow } from './followMenu';
import { notesFromTake } from './notesFromTake';
import { NumberMenu } from './numberMenu';
import { addTake, RoundsMenu } from './roundsMenu';
import { SilenceMenu } from './silenceMenu';
import { TempoDialog } from './tempoDialog';
import { TuneMenu } from './tuneMenu';
import type { SongEdits } from './songEdits';
import type { useClips } from './useClips';

/** What the menu is for: the clip pressed, where on the screen, and the beat it could be split at. */
export interface ClipMenuAt { x: number; y: number; clipId: string; splitBeat?: number }

/** What carries the entries out, and opens the boxes from elsewhere. */
export interface ClipActs {
  /** Carries out an entry. Returns whether it is one of these. */
  pick(act: string, at: ClipMenuAt): boolean;
  /** Copies the selected clips, and takes them away for a cut. */
  copy(cut: boolean): void;
  /** Changes the selected recordings, in one undo step; clips of notes stay as they are. */
  change(fn: (c: Clip) => Clip, label: string): void;
  /** Has the selected recordings play backwards, or forwards again. */
  turn(back: boolean): void;
  openFit(x: number, y: number, clipId: string): void;
  openRounds(x: number, y: number, clipId: string): void;
  /** The box that is open, to be drawn. */
  boxes: ReactNode;
}

/** The box that asks how many semitones higher recordings are to sound. */
export const TransposeMenu = ({ x, y, now, onSemis, onClose }: { x: number; y: number; now: number; onSemis(n: number): void; onClose(): void }) => (
  <NumberMenu x={x} y={y} title="Transpose the recording" unit="semitones (0 as it was recorded)" act="Transpose" value={now} min={-MAX_SEMIS} max={MAX_SEMIS} step={1} onNumber={onSemis} onClose={onClose} />
);

/** The actions. takes: which tracks show their takes under each other, where that can be. onOpen shows a clip large, onJoined is told of what several clips became, one on each track, onTrack of a track made, onSampleInfo tells about a sample, onRebuild makes tracks of a recording. */
export function useClipActs({ engine, song, clips, edits, takes, flash, onOpen, onJoined, onTrack, onSampleInfo, onAnalyse, onRebuild }: {
  engine: Engine; song: Song; clips: ReturnType<typeof useClips>; edits: SongEdits; takes?: { has(trackId: string): boolean; toggle(trackId: string): void };
  flash(text: string): void; onOpen(clipId: string): void; onJoined?(clipIds: readonly string[]): void; onTrack?(id: string): void; onSampleInfo(id: string): void; onAnalyse(s: AnalyseSubject): void; onRebuild(clipId: string): void;
}): ClipActs {
  const [fitting, setFitting] = useState<{ x: number; y: number; clipId: string } | null>(null);
  const [rounds, setRounds] = useState<{ x: number; y: number; clipId: string } | null>(null);
  /** Where the volume of the selected recordings is asked for, and what it is now, in decibels. */
  const [level, setLevel] = useState<{ x: number; y: number; db: number } | null>(null);
  /** Where it is asked how far to transpose, and how far they are now. */
  const [semis, setSemis] = useState<{ x: number; y: number; now: number } | null>(null);
  /** Where it is asked how to put the selected recordings in tune. */
  const [tuning, setTuning] = useState<{ x: number; y: number } | null>(null);
  /** Where it is asked what silence to take out of them. */
  const [silencing, setSilencing] = useState<{ x: number; y: number } | null>(null), endSilencing = useCallback(() => setSilencing(null), [setSilencing]);
  /** The recording whose tempo and chords are looked for. */
  const [hearing, setHearing] = useState<string | null>(null), endHearing = useCallback(() => setHearing(null), [setHearing]);
  const { selected } = clips, one = selected.length === 1, songNow = useLatest(song);
  /** What is being joined or sliced. */
  const [making, setMaking] = useState<BounceWhat | null>(null), endMaking = useCallback(() => setMaking(null), [setMaking]), endTuning = useCallback(() => setTuning(null), [setTuning]);
  // Notes just written from a melody are opened once the song here has them
  const written = useRef<string | null>(null);
  useEffect(() => {
    const id = written.current;
    if (!id || !placedClips(song, [id]).length) return;
    written.current = null;
    onOpen(id);
  }, [song, onOpen]);

  const change: ClipActs['change'] = (fn, label) =>
    edits.change(s => placedClips(s, selected).reduce((x, p) => (isAudioClip(p.clip) ? putClip(x, p.trackId, fn(p.clip)) : x), s), label);
  const turn = (back: boolean) => change(c => withBack(c, back, song), `Turned ${one ? 'a recording' : 'recordings'} ${back ? 'round' : 'forwards again'}`);
  const copy = (cut: boolean) => {
    const { n, more } = clips.copy();
    if (cut) clips.remove(true);
    flash(`${cut ? 'Cut' : 'Copied'} ${n === 1 ? 'the clip' : `${n} clips`}. Paste puts ${n === 1 ? 'it' : 'them'} where the mouse is on a lane, or else at the playhead.${more}`);
  };
  /** Selects what clips were joined into: it goes on under the id of the first of each track. */
  const joined = (ids: readonly string[]) => { clips.select(ids); onJoined?.(ids); };
  const joinClipsOfNotes = () => {
    const made = joinNotes(song, selected);
    if (typeof made === 'string') { flash(made); return; }
    edits.change(s => { const now = joinNotes(s, selected); return typeof now === 'string' ? s : now.song; }, 'Joined clips of notes');
    joined(made.ids);
  };
  const join = () => {
    const firsts = joinsOf(song, selected).map(j => j.clips[0].id);
    if (!wholeAgain(song, selected)) { setMaking({ join: selected }); return; }
    edits.change(s => wholeAgain(s, selected) ?? s, 'Joined recordings');
    joined(firsts);
    flash('They are one recording again, as before they were split.');
  };
  const slice = async () => {
    const hits = await hitsOfSamples(engine.ctx, placedClips(song, selected).flatMap(p => p.clip.audio?.sample ?? [])), plan = planSlices(songNow.current, selected, hits);
    if (typeof plan === 'string') flash(plan); else setMaking({ slice: plan });
  };
  const made = (next: Song) => {
    const track = addedTrack(song, next);
    if (track) onTrack?.(track.id); else if (making && 'join' in making) joined(joinsOf(song, making.join).map(j => j.clips[0].id));
  };
  const pick = (act: string, { x, y, clipId, splitBeat }: ClipMenuAt): boolean => {
    const clip = placedClips(song, [clipId])[0]?.clip, take = clip && isAudioClip(clip) ? clip.audio : undefined, span = spanOf(placedClips(song, selected));
    const look = lookOfAct(act), knob = knobOfAct(act);
    if (look) edits.change(s => showClips(s, selected, look), lookLabel(look, selected.length));
    else if (knob) {
      const only = knob === 'all' ? undefined : knob, name = only && changedKnobs(song, selected).find(k => k.trackId === only.trackId && knobKey(k.line) === knobKey(only.place))?.line.name;
      edits.change(s => withoutKnobChanges(s, selected, only), name ? `Removed changes of ${name}` : 'Removed changes of knobs');
    } else if (act === 'split') { if (splitBeat !== undefined) clips.split(splitBeat); }
    else if (act === 'gaps') clips.closeGaps();
    else if (act === 'dup' || act === 'duplinked') clips.duplicate(act === 'duplinked');
    else if (act === 'unlink') clips.unlink();
    else if (act === 'all') clips.selectAll();
    else if (act === 'selectlinked') clips.selectLinked();
    else if (act === 'copy' || act === 'cut') copy(act === 'cut');
    else if (act === 'repeat') clips.toggleRepeat();
    else if (act === 'loop') { if (span) edits.change(s => loopSong(s, span.start, span.end), 'Looped the song over a clip'); }
    else if (act === 'remove' || act === 'removeall') clips.remove(act === 'removeall');
    else if (act === 'round') setRounds({ x, y, clipId });
    else if (act === 'stack') edits.change(s => stackTakes(s, [clipId]), 'Kept one clip playing where they overlap');
    else if (act === 'onetake') edits.change(s => droppingTakes(s, selected, withoutOthers), 'Deleted the other takes');
    else if (act === 'newtake' || act === 'emptytake') addTake(edits, clipId, act === 'emptytake');
    else if (act === 'join' && !take) joinClipsOfNotes();
    else if (pickFollow(act, selected, () => songNow.current, edits, engine.ctx, flash)) return true;
    else if (!take) return false;
    else if (act === 'louder' || act === 'quieter') change(c => withGain(c, act === 'louder' ? GAIN_STEP_DB : -GAIN_STEP_DB), `Made ${one ? 'a recording' : 'recordings'} ${act}`);
    else if (act === 'level') setLevel({ x, y, db: Math.round(gainDb(take) * 10) / 10 });
    else if (act === 'join') join();
    else if (act === 'slice') void slice();
    else if (act === 'fit') setFitting({ x, y, clipId });
    else if (act === 'heard') setHearing(clipId);
    else if (act === 'rebuild') onRebuild(clipId);
    else if (act === 'semis') setSemis({ x, y, now: take.semis ?? 0 });
    else if (act === 'tune') setTuning({ x, y });
    else if (act === 'silence') setSilencing({ x, y });
    else if (act === 'back') turn(!take.back);
    else if (lineOfAct(act)) change(c => withoutLine(c, lineOfAct(act)!), clearedLine(lineOfAct(act)!, selected.length));
    else if (act === 'nofades') change(c => withFades(c, { in: 0, out: 0 }), 'Removed the fades');
    else if (act === 'crossfade') edits.change(s => crossfadeOverlaps(s, selected), 'Crossfaded recordings');
    else if (act === 'whole') change(c => wholeTake(c, song), one ? 'Showed the whole recording' : 'Showed the whole recordings');
    else if (act === 'analyse') onAnalyse({ sample: take.sample });
    else if (isNotesOf(act)) void notesFromTake(engine.ctx, act, clipId, () => songNow.current, edits, flash, id => { written.current = id; });
    else if (act === 'sampleinfo') onSampleInfo(take.sample);
    else if (act === 'save') void saveTakeFile(engine.ctx, take.sample, flash);
    else return false;
    return true;
  };
  /** The track of the clip whose take is being chosen. */
  const roundsOn = (rounds && placedClips(song, [rounds.clipId])[0]?.trackId) ?? '';
  return {
    pick, copy, change, turn, openFit: (x, y, clipId) => setFitting({ x, y, clipId }), openRounds: (x, y, clipId) => setRounds({ x, y, clipId }),
    boxes: <>
      {making && <BounceDialog engine={engine} song={song} what={making} edits={edits} flash={flash} onDone={made} onClose={endMaking} />}
      {fitting && <FitMenu {...fitting} song={song} selected={selected} edits={edits} onClose={() => setFitting(null)} />}
      {hearing && <TempoDialog ctx={engine.ctx} song={song} clipId={hearing} edits={edits} flash={flash} onClose={endHearing} />}
      {rounds && <RoundsMenu {...rounds} song={song} selected={selected} edits={edits} rows={takes && { open: takes.has(roundsOn), toggle: () => takes.toggle(roundsOn) }} onClose={() => setRounds(null)} />}
      {level && <NumberMenu x={level.x} y={level.y} title="Volume of the recording" unit="dB (0 as it was recorded)" act="Set it" value={level.db} min={MIN_GAIN_DB} max={MAX_GAIN_DB} step={0.5}
        onNumber={db => change(c => withGainDb(c, db), one ? 'Set the volume of a recording' : 'Set the volume of recordings')} onClose={() => setLevel(null)} />}
      {semis && <TransposeMenu {...semis} onSemis={n => change(c => withSemis(c, n), one ? 'Transposed a recording' : 'Transposed recordings')} onClose={() => setSemis(null)} />}
      {tuning && <TuneMenu {...tuning} ctx={engine.ctx} song={song} selected={selected} edits={edits} onClose={endTuning} />}
      {silencing && <SilenceMenu {...silencing} ctx={engine.ctx} song={song} selected={selected} edits={edits} onDone={(parts, said) => { clips.select(parts); flash(said); }} onClose={endSilencing} />}
    </>,
  };
}
