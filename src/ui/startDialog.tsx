// Starting what the address asked for (openedAddress.ts). A browser plays no sound and gives no page the whole screen before a click or a key,
// so one press is asked for, unless there is only sound to start and the browser lets it.
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import type { Engine } from '../audio/Engine';
import type { Beginning } from './openedAddress';
import { playSong } from './playSong';
import { fullScreen } from './present/useFullScreen';
import { SmallDialog } from './smallDialog';

/** What the press does, in words. */
const WORDS = { both: 'Plays the song and presents it in full screen. Press Esc to leave the full screen, and Space to stop.', present: 'Presents the song in full screen. Press Esc to leave it, and Space to play.', play: 'Plays the song.' };

/** The dialog. name: the song's; onDone: closes it, and must stay the same. */
export function StartDialog({ engine, name, beginning: { present, play }, onDone }: { engine: Engine; name: string; beginning: Beginning; onDone(): void }) {
  const running = useSyncExternalStore(engine.subscribe, engine.isRunning), button = useRef<HTMLButtonElement>(null);
  const start = useCallback(() => {
    if (present) fullScreen.set(true); // at once, while the press counts
    if (play) void engine.settled().then(() => playSong(engine));
    onDone();
  }, [engine, present, play, onDone]);
  // Sound that runs though nobody has touched the page: the browser needs no press for it
  useEffect(() => { if (running && !present && navigator.userActivation?.hasBeenActive === false) start(); }, [running, present, start]);
  useEffect(() => { button.current?.focus(); }, []);
  return (
    <SmallDialog id="start-title" title={name} onCancel={onDone} buttons={<>
      <button ref={button} className="primary" onClick={start}>Start</button>
      <button onClick={onDone}>Cancel</button>
    </>}>
      <p>{WORDS[present && play ? 'both' : present ? 'present' : 'play']}</p>
    </SmallDialog>
  );
}
