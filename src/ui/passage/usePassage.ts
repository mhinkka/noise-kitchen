// Playing and recording the part of a clip chosen in the piano roll or the recording editor, apart from the song that the toolbar plays.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { Engine } from '../../audio/Engine';
import { fitRange, passageOf, type BeatRange } from '../../core/passage';
import type { Clip } from '../../core/song';
import { useLatest } from '../hooks';
import { getSettings, setSettings, useSettings } from '../settings';
import { soundOn } from '../soundOn';
import type { Recording } from '../useRecording';

/** The chosen part of the clip, and what plays and records it. */
export interface PassageControls {
  /** The beats chosen, or undefined for the whole clip. */
  range?: BeatRange;
  choose(range?: BeatRange): void;
  /** Whether the passage plays, and whether it is being recorded. */
  playing: boolean;
  recording: boolean;
  /** Plays the passage from its start, or stops it. */
  play(): void;
  /** Records the passage from its start, or stops it. */
  record(): void;
  /** Whether the other tracks play too. */
  others: boolean;
  setOthers(on: boolean): void;
  /** Whether the passage plays over and over. */
  loop: boolean;
  setLoop(on: boolean): void;
}

/** The passage of the clip open in an editor. It stops when that closes. whole: what plays while no beats are chosen, if not the whole clip. */
export function usePassage(engine: Engine, clip: Clip, trackId: string, recording: Recording, whole?: BeatRange): PassageControls {
  const { transport } = engine;
  const { rollOthers: others, rollLoop: loop } = useSettings();
  const playing = !!useSyncExternalStore(transport.subscribe, () => transport.passage);
  const [chosen, choose] = useState<BeatRange>();
  const range = fitRange(chosen, clip); // the clip may have become shorter since
  const latest = useLatest({ clip, range: range ?? whole, recording });
  useEffect(() => () => { if (transport.passage) transport.stop(); }, [transport]);

  const actions = useMemo(() => {
    const passage = () => ({ ...passageOf(latest.current.clip, latest.current.range, getSettings().rollOthers ? undefined : trackId), loop: getSettings().rollLoop });
    return {
      play: () => {
        if (transport.passage) { transport.stop(); return; }
        soundOn(engine);
        transport.playPassage(passage());
      },
      record: () => {
        if (transport.passage && latest.current.recording.recording) transport.stop();
        else latest.current.recording.passage(passage(), latest.current.clip.id);
      },
      setOthers: (on: boolean) => {
        setSettings({ rollOthers: on });
        transport.changePassage({ only: on ? undefined : trackId });
      },
      setLoop: (on: boolean) => {
        setSettings({ rollLoop: on });
        transport.changePassage({ loop: on });
      },
    };
  }, [engine, transport, trackId, latest]);
  return { range, choose, playing, recording: playing && recording.recording, others, loop, ...actions };
}
