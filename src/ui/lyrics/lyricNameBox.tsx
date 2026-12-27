// The little box that asks for a name: of further lyrics of the song, such as a translation, or a new one for those that show. The rules are in core/lyricSets.ts.
import { useState } from 'react';
import { addLyrics, FIRST_LYRICS, lyricNames, MAX_LYRICS_NAME, renameLyrics, shownLyrics } from '../../core/lyricSets';
import type { Song } from '../../core/song';
import { ModuleMenu } from '../moduleMenu';
import { useFieldFocus } from '../tracks/fieldFocus';
import type { SongEdits } from '../tracks/songEdits';

/** The box at a place. adding: whether it adds lyrics rather than renaming; onAdded: told after it did. */
export function LyricNameBox({ x, y, adding, song, edits, onAdded, onClose }: { x: number; y: number; adding: boolean; song: Song; edits: SongEdits; onAdded(): void; onClose(): void }) {
  const old = lyricNames(song)[shownLyrics(song)] ?? FIRST_LYRICS, field = useFieldFocus(), [name, setName] = useState(adding ? '' : old), ready = !!name.trim();
  const pick = (act: string) => {
    if (!ready) return;
    if (act === 'rename') edits.change(s => renameLyrics(s, name), `Renamed the lyrics “${old}”`);
    else { edits.change(s => addLyrics(s, name, act === 'copy' ? s.lyrics : []), `Added the lyrics “${name.trim()}”`); onAdded(); }
  };
  const usual = !adding ? 'rename' : song.lyrics ? 'copy' : 'empty';
  return (
    <ModuleMenu x={x} y={y} title={adding ? 'Add other lyrics' : 'Rename these lyrics'} onClose={onClose} onPick={pick}
      items={adding ? [
        { act: 'copy', label: 'Start from the words there are', keys: usual === 'copy' ? 'Enter' : undefined, disabled: !ready || !song.lyrics, tip: 'For a translation: write over them line by line, or paste one with the same lines and empty lines, and they keep their times' },
        { act: 'empty', label: 'Start empty', keys: usual === 'empty' ? 'Enter' : undefined, disabled: !ready },
      ] : [{ act: 'rename', label: 'Rename', keys: 'Enter', disabled: !ready || name.trim() === old }]}>
      <div className="tl-lyricfield">
        <input ref={field} value={name} maxLength={MAX_LYRICS_NAME} dir="auto" aria-label="Name of the lyrics" placeholder="A name, such as a language" autoComplete="off"
          onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); pick(usual); if (ready) onClose(); } }} />
      </div>
    </ModuleMenu>
  );
}
