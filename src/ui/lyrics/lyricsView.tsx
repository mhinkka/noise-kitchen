// The lyrics of the song, in place of the tracks and the instrument, in three ways: following the song, as text to write, and with the
// time of each line to set. The rules are in core/lyrics.ts. See decision 175.
import { useState } from 'react';
import type { Engine } from '../../audio/Engine';
import { withLyrics, type LyricLine } from '../../core/lyrics';
import type { Song } from '../../core/song';
import { LYRIC_SIZE, setSettings, useSettings } from '../settings';
import { leaveLyrics } from '../splitView';
import type { SongEdits } from '../tracks/songEdits';
import { LyricsShown } from './lyricsShown';
import { LyricsText } from './lyricsText';
import { LyricsTimes } from './lyricsTimes';

type Mode = 'follow' | 'write' | 'times';
/** The three ways, and what each button says. */
const MODES: readonly { id: Mode; label: string; tip: string }[] = [
  { id: 'follow', label: 'Play along', tip: 'The words follow the song as it plays. Click a line to play from there.' },
  { id: 'write', label: 'Write', tip: 'Write, paste or correct the words' },
  { id: 'times', label: 'Set the times', tip: 'Say when each line is sung, by tapping along with the song' },
];
/** No lyrics: the same list each time, so that nothing is drawn again for it. */
const NONE: readonly LyricLine[] = [];

/** The view. */
export function LyricsView({ engine, song, edits }: { engine: Engine; song: Song; edits: SongEdits }) {
  const lines = song.lyrics ?? NONE, { lyricSize } = useSettings();
  const [chosen, setChosen] = useState<Mode>(lines.length ? 'follow' : 'write'), mode = lines.length ? chosen : 'write';
  return (
    <section className="ly" aria-label="Lyrics">
      <div className="ly-bar">
        <span className="ly-modes" role="group" aria-label="What to do with the lyrics">
          {MODES.map(m => (
            <button key={m.id} className={m.id === mode ? 'on' : ''} aria-pressed={m.id === mode} disabled={!lines.length && m.id !== 'write'} title={lines.length || m.id === 'write' ? m.tip : 'Write or paste the words first'} onClick={() => setChosen(m.id)}>{m.label}</button>
          ))}
        </span>
        {mode === 'follow' && (
          <label className="ly-size">Size
            <input type="range" {...LYRIC_SIZE} step={0.1} value={lyricSize} aria-label="Size of the lyrics" onChange={e => setSettings({ lyricSize: +e.target.value })} />
          </label>
        )}
        <span className="ly-space" />
        {mode === 'write' && lines.length > 0 && <button onClick={() => edits.change(s => withLyrics(s, []), 'Removed the lyrics')} title="Takes all words and their times away. Undo brings them back.">Remove</button>}
        <button className="ly-close" onClick={leaveLyrics} aria-label="Close the lyrics" title="Back to the tracks and the instrument">×</button>
      </div>
      {mode === 'follow' ? <LyricsShown engine={engine} song={song} lines={lines} onTimes={() => setChosen('times')} />
        : mode === 'write' ? <LyricsText lines={lines} edits={edits} onWrite={() => setChosen('write')} />
          : <LyricsTimes engine={engine} song={song} lines={lines} edits={edits} />}
    </section>
  );
}
