// Playing a song that was just opened, as soon as the engine has it and its samples.
import { useCallback, useEffect, useRef } from 'react';
import type { Engine } from '../audio/Engine';
import type { Song } from '../core/song';
import { useLatest } from './hooks';

/**
 * Returns a function to call together with a change of the song: once the engine has the changed song, it plays from the
 * playhead. To be used after the effect that gives the engine the song. If the song is replaced meanwhile, it stays silent.
 */
export function usePlayWhenReady(engine: Engine, song: Song): () => void {
  const wanted = useRef(false), latest = useLatest(song);
  useEffect(() => {
    if (!wanted.current) return;
    wanted.current = false;
    void engine.settled().then(() => { if (latest.current === song) engine.transport.play(); });
  }, [engine, song, latest]);
  return useCallback(() => { wanted.current = true; }, []);
}
