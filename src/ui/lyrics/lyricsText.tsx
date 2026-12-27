// Writing the lyrics: one field with all the words, a line to a line. Lines that stay keep their times (editedLyrics).
import { editedLyrics, isSung, lyricsText, MAX_LYRIC_LINES, withLyrics, type LyricLine } from '../../core/lyrics';
import { useLiveField } from '../liveField';
import type { SongEdits } from '../tracks/songEdits';

/** The field, and how many of the lines have a time. onWrite: the field got the focus, so it must stay when the first word is there. */
export function LyricsText({ lines, edits, onWrite }: { lines: readonly LyricLine[]; edits: SongEdits; onWrite(): void }) {
  const field = useLiveField((text, fresh) => {
    if (fresh) edits.begin('Changed the lyrics');
    edits.set(s => withLyrics(s, editedLyrics(s.lyrics ?? [], text)));
  });
  const sung = lines.filter(isSung), placed = sung.filter(l => l.beat !== undefined).length;
  return (
    <div className="ly-write" onFocusCapture={onWrite}>
      <textarea aria-label="Lyrics" dir="auto" spellCheck={false} value={lyricsText(lines)} {...field}
        placeholder={'Write or paste the words here, a line to a line.\n\nLeave an empty line between verses.'} />
      <p className="ly-count">{!sung.length ? 'The words are saved with the song.' : `${sung.length} ${sung.length === 1 ? 'line' : 'lines'}, ${placed === sung.length ? 'all with times' : `${placed || 'none'} with a time`}. Lines you leave as they are keep their times.`}
        {lines.length >= MAX_LYRIC_LINES && ` A song keeps ${MAX_LYRIC_LINES} lines at most.`}</p>
    </div>
  );
}
