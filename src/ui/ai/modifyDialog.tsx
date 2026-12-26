// Modify with the assistant, from the Song menu: has the assistant work on the song at hand in the same passes as on a file being opened, after the
// user said what the music is, how far it may go and whether the instruments stay. See decision 150.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { TrackOrigin } from '../../core/ai/songDigest';
import type { Song } from '../../core/song';
import { sampleIds } from '../../core/subpatch';
import { isLoadedId } from '../../core/sampleId';
import { songName } from '../../core/songShare';
import { costText, ImproveHow, NO_ROOM, useImproveFields } from '../midiImport/improveChoice';
import { Toggle } from '../settingRows';
import { getSettings } from '../settings';
import { useAssistantWay } from './assistantAccess';
import type { AssistantLoop } from './assistantLoop';
import type { Improvement } from './improver';

/** Which tracks keep their instrument: all if the user wants that, and always those that play samples the user loaded, as nothing else sounds like them. */
export const originsOf = (s: Song, keepAll: boolean): TrackOrigin[] => s.tracks.map(t => ({ byHand: keepAll || sampleIds(t.instrument).some(isLoadedId) }));

/** loop: the assistant's; onModify: starts it on the song. */
export function ModifyDialog({ song, loop, onModify, onClose }: { song: Song; loop: AssistantLoop; onModify(how: Improvement): void; onClose(): void }) {
  const way = useAssistantWay(), running = useSyncExternalStore(loop.subscribe, () => loop.running);
  const chosen = useImproveFields(songName(song)), [keepAll, setKeepAll] = useState(true), closer = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closer.current?.focus(); // so that keys no longer play the rack
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [onClose]);
  if (!way) return null;
  const modify = () => {
    const savedAs = chosen.original(song);
    if (savedAs !== null) onModify({ file: 'song', level: getSettings().improveLevel, wish: chosen.fields.wish, tracks: originsOf(song, keepAll), savedAs });
  };
  return (
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lib midi-open" role="dialog" aria-modal="true" aria-labelledby="modify-title">
        <header>
          <h2 id="modify-title">Modify with the assistant</h2>
          <button ref={closer} className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <section className="lib-one song-modify">
          <p className="empty">The assistant works on “{songName(song)}” by itself, in two to four passes that its panel shows. It cannot hear the song, so it goes by the notes, what it knows of the style, and measured levels. {costText(way)} One Undo brings back the song as it is now.</p>
          <ImproveHow file="song" chosen={chosen} keeps={keepAll} more={<Toggle label="Keep the instruments" value={keepAll} onChange={setKeepAll}
            help={keepAll ? 'Every track keeps the instrument it has. Its knobs may be turned, and effects added to it.' : 'Tracks may get other instruments, except those that play samples you loaded.'} />} />
        </section>
        <footer className="lib-foot">
          {chosen.noRoom && <p className="note bad" role="alert">{NO_ROOM}</p>}
          {running && <p className="note">The assistant is answering now. Wait for it to end, or stop it, to have it modify this song.</p>}
          <div className="instbtns"><button className="primary" disabled={running} onClick={modify}>Modify the song</button></div>
        </footer>
      </div>
    </div>
  );
}
