// Playing and recording the part of a clip chosen in the piano roll or the recording editor, apart from the song that the toolbar plays.
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { Engine } from '../../audio/Engine';
import { beatsAt, passageOf, rangeIn, withRange, type BeatRange } from '../../core/passage';
import type { Clip, Song } from '../../core/song';
import { useLatest } from '../hooks';
import type { SongEdits } from '../tracks/songEdits';
import { getSettings, setSettings, useSettings } from '../settings';
import { playSong } from '../playSong';
import { soundOn } from '../soundOn';
import type { Recording } from '../useRecording';

/** The chosen part of the clip, and what plays and records it. */
export interface PassageControls {
  /** The beats chosen, or undefined for the whole clip. */
  range?: BeatRange;
  /** Chooses beats, as an undo step of its own. */
  choose(range?: BeatRange): void;
  /** Shows beats as chosen while they are dragged; null shows those that are. */
  preview(range: BeatRange | null): void;
  /** Whether the passage plays, and whether it is being recorded. */
  playing: boolean;
  recording: boolean;
  /** Plays the passage from its start, or stops it. */
  play(): void;
  /** Plays from a beat of the song on: round and round in the passage if Loop is on, unless the beat is past its end, and otherwise the song. Always the same function. */
  playFrom(beat: number): void;
  /** Records the passage from its start, or stops it. */
  record(): void;
  /** Whether the passage plays over and over. */
  loop: boolean;
  setLoop(on: boolean): void;
}

/** The passage of the clip open in an editor. It stops when that closes. The beats chosen are kept in the song. whole: what plays while no beats are chosen, if not the whole clip. */
export function usePassage(engine: Engine, song: Song, edits: SongEdits, clip: Clip, recording: Recording, whole?: BeatRange): PassageControls {
  const { transport } = engine;
  const { rollLoop: loop } = useSettings();
  const playing = !!useSyncExternalStore(transport.subscribe, () => transport.passage);
  const [shown, preview] = useState<BeatRange | null>(null);
  const range = shown ?? rangeIn(song, clip);
  const latest = useLatest({ song, edits, clip, range: range ?? whole, recording });
  // A loop that plays follows the beats chosen meanwhile, also by Undo. What is recorded keeps to where it began
  const { from, to } = passageOf(clip, range ?? whole), follows = !shown && !recording.recording;
  useEffect(() => { if (follows) transport.movePassage({ from, to }); }, [transport, from, to, follows]);
  useEffect(() => () => { if (transport.passage) transport.stop(); }, [transport]);

  const choose = useCallback((to?: BeatRange) => {
    const { song: s, clip: c, edits: by } = latest.current;
    preview(null);
    if (withRange(s, c, to) !== s) by.change(x => withRange(x, c, to), to ? `Chose ${beatsAt(s, c, to)}` : 'Chose the whole clip');
  }, [latest]);
  const actions = useMemo(() => {
    const passage = () => ({ ...passageOf(latest.current.clip, latest.current.range), loop: getSettings().rollLoop });
    return {
      play: () => {
        if (transport.passage) { transport.stop(); return; }
        soundOn(engine);
        transport.playPassage(passage());
      },
      playFrom: (beat: number) => {
        const p = passage();
        if (!p.loop || beat >= p.to) { playSong(engine, beat); return; }
        soundOn(engine);
        transport.seek(beat); // where the playhead is again once it is stopped
        transport.playPassage({ ...p, at: beat });
      },
      record: () => {
        if (transport.passage && latest.current.recording.recording) transport.stop();
        else latest.current.recording.passage(passage(), latest.current.clip.id);
      },
      setLoop: (on: boolean) => {
        setSettings({ rollLoop: on });
        transport.loopPassage(on);
      },
    };
  }, [engine, transport, latest]);
  return { range, choose, preview, playing, recording: playing && recording.recording, loop, ...actions };
}
