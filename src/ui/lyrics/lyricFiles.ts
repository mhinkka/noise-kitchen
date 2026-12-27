// Lyrics from files and back: LRC and plain text files, opened with a button or dropped on the view, saved as LRC, and the words as text.
import { isSung, lyricsText, withLyrics } from '../../core/lyrics';
import { lyricNames, shownLyrics } from '../../core/lyricSets';
import { readLrc, writeLrc } from '../../core/lrc';
import type { Song } from '../../core/song';
import { songName } from '../../core/songShare';
import { saveFile } from '../download';
import { fileName } from '../fileTab';
import { useFileDrop } from '../midiImport/useMidiImport';
import type { SongEdits } from '../tracks/songEdits';

/** What to ask the browser's file dialog for. */
export const LYRIC_ACCEPT = '.lrc,.txt,text/plain';
/** Which files are taken when dropped, and the largest that can be lyrics, in bytes. */
const NAME = /\.(lrc|txt)$/i, MAX_BYTES = 1024 * 1024;

/** The bytes of a file as text: UTF-8 or UTF-16 in newer ones, Latin-1 in old ones. */
export function decoded(bytes: Uint8Array): string {
  const [a, b] = bytes;
  if ((a === 0xff && b === 0xfe) || (a === 0xfe && b === 0xff)) return new TextDecoder(a === 0xff ? 'utf-16le' : 'utf-16be').decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('latin1').decode(bytes); }
}

/** What can be done with files. onOpened: told after one was opened, with whether it had times. */
export function useLyricFiles(song: Song, edits: SongEdits, flash: (msg: string) => void, onOpened: (timed: boolean) => void) {
  const open = async (file: File) => {
    if (file.size > MAX_BYTES) { flash('That file is too large to be lyrics.'); return; }
    let text: string;
    try { text = decoded(new Uint8Array(await file.arrayBuffer())); } catch { flash('That file could not be read.'); return; }
    const { lines, timed, title } = readLrc(text, song), sung = lines.filter(isSung).length;
    if (!sung || text.includes('\0')) { flash(`There are no words in “${file.name}”.`); return; }
    edits.change(s => ({ ...withLyrics(s, lines), ...(title && !s.name?.trim() ? { name: title } : {}) }), `Opened the lyrics “${file.name}”`);
    flash(`Opened ${sung} ${sung === 1 ? 'line' : 'lines'} ${timed ? 'with their times' : 'without times: use Set the times'}. Undo brings back what was there.`);
    onOpened(timed);
  };
  const { on: drop } = useFileDrop((_first, _at, all) => {
    const file = all.find(f => NAME.test(f.name));
    if (file) void open(file); else flash('Drop an LRC or text file with lyrics here. Music and recordings go on the tracks.');
  });
  return {
    open,
    async save() {
      const which = lyricNames(song)[shownLyrics(song)], name = fileName(which ? `${songName(song)} ${which}` : songName(song), 'lyrics', '.lrc');
      try { flash(`Saved ${await saveFile(name, writeLrc(song), 'text/plain')}.`); } catch { flash('The file could not be saved: the browser may have blocked the download.'); }
    },
    async copy() {
      try { await navigator.clipboard.writeText(lyricsText(song.lyrics ?? [])); flash('Copied the words.'); } catch { flash('Copying was blocked: select the words under Write and copy them there.'); }
    },
    /** The handlers for files dropped on the view. */
    drop,
  };
}
