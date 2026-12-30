// Playing and recording the part of a clip chosen in the piano roll or the recording editor, apart from the song that the toolbar plays.
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { Engine } from '../../audio/Engine';
import { beatsAt, passageOf, rangeIn, withRange, type BeatRange } from '../../core/passage';
import { activeLoop, loopSong, removeLoop, toggleLoop, type Clip, type Song } from '../../core/song';
import { loopToggled } from '../../core/undoLabels';
import { useLatest } from '../hooks';
import type { SongEdits } from '../tracks/songEdits';
import { playSong } from '../playSong';
import { soundOn } from '../soundOn';
import type { Recording } from '../useRecording';

/** The chosen part of the clip, and what plays and records it. */
export interface PassageControls {
  /** The beats chosen, which are the song's loop, on or off, and may reach out of the clip; undefined for the whole clip. */
  range?: BeatRange;
  /** Whether they are being dragged now, and not chosen yet. */
  drawing: boolean;
  /** Chooses beats, as an undo step of its own. */
  choose(range: BeatRange): void;
  /** Shows beats as chosen while they are dragged; null shows those that are. */
  preview(range: BeatRange | null): void;
  /** Whether the passage plays, and whether it is being recorded. */
  playing: boolean;
  recording: boolean;
  /** Plays the passage from its start, or stops it. */
  play(): void;
  /** Plays the song from a beat on, with its loop. Always the same function. */
  playFrom(beat: number): void;
  /** Records the passage from its start, or stops it. */
  record(): void;
  /** Whether the song's loop is on, and so the passage plays over and over. */
  loop: boolean;
  /** Switches the song's loop on or off, as the button of the toolbar does. A song without one gets one here. */
  toggleLoop(): void;
  /** Takes the song's loop away. */
  removeLoop(): void;
}

/**
 * The passage of the clip open in an editor. It stops when that closes. The beats chosen and Loop are the song's own loop, so every editor and the
 * tracks show the same. whole: what plays while the loop is elsewhere, if not the whole clip; apart: the clip is of the grid to launch, at no place of the song.
 */
export function usePassage(engine: Engine, song: Song, edits: SongEdits, clip: Clip, recording: Recording, { whole, apart }: { whole?: BeatRange; apart?: boolean } = {}): PassageControls {
  const { transport } = engine;
  const loop = !!activeLoop(song);
  const playing = !!useSyncExternalStore(transport.subscribe, () => transport.passage);
  const [shown, preview] = useState<BeatRange | null>(null);
  const range = shown ?? (apart ? undefined : rangeIn(song, clip));
  const latest = useLatest({ song, edits, clip, range: range ?? whole, recording });
  // A passage that plays follows the loop meanwhile, whoever changes it, also Undo. What is recorded keeps to where it began
  const { from, to } = passageOf(clip, range ?? whole), follows = !shown && !recording.recording;
  useEffect(() => { transport.loopPassage(loop); }, [transport, loop]);
  useEffect(() => { if (follows) transport.movePassage({ from, to }); }, [transport, from, to, follows]);
  useEffect(() => () => { if (transport.passage) transport.stop(); }, [transport]);

  const choose = useCallback((to: BeatRange) => {
    const { song: s, clip: c, edits: by } = latest.current;
    preview(null);
    if (withRange(s, c, to) !== s) by.change(x => withRange(x, c, to), `Chose ${beatsAt(s, c, to)}`);
  }, [latest]);
  const actions = useMemo(() => {
    const passage = () => ({ ...passageOf(latest.current.clip, latest.current.range), loop: !!activeLoop(latest.current.song) });
    return {
      play: () => {
        if (transport.passage) { transport.stop(); return; }
        soundOn(engine);
        transport.playPassage(passage());
      },
      playFrom: (beat: number) => playSong(engine, beat),
      record: () => {
        if (transport.passage && latest.current.recording.recording) transport.stop();
        else latest.current.recording.passage(passage(), latest.current.clip.id);
      },
      toggleLoop: () => {
        const { song: s, edits: by } = latest.current, { from: a, to: b } = passage();
        by.change(x => (x.loop ? toggleLoop(x) : loopSong(x, a, b)), loopToggled(s));
      },
      removeLoop: () => latest.current.edits.change(removeLoop, 'Removed the loop'),
    };
  }, [engine, transport, latest]);
  return { range, drawing: !!shown, choose, preview, playing, recording: playing && recording.recording, loop, ...actions };
}
