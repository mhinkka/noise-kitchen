// The lyrics of the song, in place of the tracks and the instrument, in three ways: following the song, as text to write, and with the
// time of each line to set. The rules are in core/lyrics.ts. See decision 175.
import { useRef, useState, useSyncExternalStore } from 'react';
import type { Engine } from '../../audio/Engine';
import { isSung, type LyricLine } from '../../core/lyrics';
import { lyricNames, MAX_LYRIC_SETS, removeLyrics, showLyrics, shownLyrics } from '../../core/lyricSets';
import type { Song } from '../../core/song';
import { ModuleMenu } from '../moduleMenu';
import { playOrStop } from '../playSong';
import { LYRIC_SIZE, setSettings, useSettings } from '../settings';
import { leaveLyrics } from '../splitView';
import type { SongEdits } from '../tracks/songEdits';
import { LineFinder, hasRecordings } from './lineFinder';
import { LyricChoice } from './lyricChoice';
import { LYRIC_ACCEPT, useLyricFiles } from './lyricFiles';
import { LyricNameBox } from './lyricNameBox';
import { LyricsShown } from './lyricsShown';
import { LyricsText } from './lyricsText';
import { LyricsTimes } from './lyricsTimes';
import { useFullScreen } from './useFullScreen';

type Mode = 'follow' | 'write' | 'times';
/** The three ways, and what each button says. */
const MODES: readonly { id: Mode; label: string; tip: string }[] = [
  { id: 'follow', label: 'Play along', tip: 'The words follow the song as it plays. Click a line to play from there.' },
  { id: 'write', label: 'Write', tip: 'Write, paste or correct the words' },
  { id: 'times', label: 'Set the times', tip: 'Say when each line is sung, by tapping along with the song' },
];
/** No lyrics: the same list each time, so that nothing is drawn again for it. */
const NONE: readonly LyricLine[] = [];

/** The view. flash: shows a message. */
export function LyricsView({ engine, song, edits, flash }: { engine: Engine; song: Song; edits: SongEdits; flash(msg: string): void }) {
  const lines = song.lyrics ?? NONE, { lyricSize } = useSettings();
  const [chosen, setChosen] = useState<Mode>(lines.length ? 'follow' : 'write'), mode = lines.length ? chosen : 'write';
  const files = useLyricFiles(song, edits, flash, timed => setChosen(timed ? 'follow' : 'write')), picker = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null), [finder, setFinder] = useState<{ x: number; y: number } | null>(null);
  const names = lyricNames(song), shown = shownLyrics(song), [naming, setNaming] = useState<{ x: number; y: number; adding: boolean } | null>(null);
  const [full, setFull] = useFullScreen(), { transport } = engine, playing = useSyncExternalStore(transport.subscribe, () => transport.playing);
  const pick = (act: string) => {
    if (act === 'open') picker.current?.click();
    else if (act === 'save') void files.save();
    else if (act === 'copyWords') void files.copy();
    else if (act === 'find') setFinder(menu);
    else if (act === 'add' || act === 'rename') { if (menu) setNaming({ ...menu, adding: act === 'add' }); }
    else edits.change(removeLyrics, names.length ? `Removed the lyrics “${names[shown]}”` : 'Removed the lyrics');
  };
  return (
    <section className={'ly' + (full ? ' ly-full' : '')} aria-label="Lyrics" {...files.drop}>
      <div className="ly-bar">
        <span className="ly-modes" role="group" aria-label="What to do with the lyrics">
          {MODES.map(m => (
            <button key={m.id} className={m.id === mode ? 'on' : ''} aria-pressed={m.id === mode} disabled={!lines.length && m.id !== 'write'} title={lines.length || m.id === 'write' ? m.tip : 'Write or paste the words first'} onClick={() => setChosen(m.id)}>{m.label}</button>
          ))}
        </span>
        {names.length > 0 && <LyricChoice label="Lyrics" names={names} at={shown} onChange={i => edits.change(s => showLyrics(s, i), `Showed the lyrics “${names[i]}”`)} />}
        {mode === 'follow' && (
          <label className="ly-size">Size
            <input type="range" {...LYRIC_SIZE} step={0.1} value={lyricSize} aria-label="Size of the lyrics" onChange={e => setSettings({ lyricSize: +e.target.value })} />
          </label>
        )}
        <span className="ly-space" />
        {full && <button onClick={() => playOrStop(engine)}>{playing ? 'Stop' : 'Play'}</button>}
        <button aria-haspopup="menu" aria-expanded={!!menu} title="Open and save lyrics as files, and more" onClick={e => { const b = e.currentTarget.getBoundingClientRect(); setMenu({ x: b.left, y: b.bottom + 4 }); }}>File ▾</button>
        <button aria-pressed={full} className={full ? 'on' : ''} onClick={() => setFull(!full)} title={full ? 'Back to the app (Esc)' : 'The words fill the whole screen, to be read from afar'}>{full ? 'Leave full screen' : 'Full screen'}</button>
        <button className="ly-close" onClick={() => { setFull(false); leaveLyrics(); }} aria-label="Close the lyrics" title="Back to the tracks and the instrument">×</button>
      </div>
      <input ref={picker} type="file" hidden accept={LYRIC_ACCEPT} aria-label="Open lyrics" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void files.open(f); }} />
      {menu && <ModuleMenu {...menu} title="Lyrics" onClose={() => setMenu(null)} onPick={pick} items={[
        { act: 'open', label: 'Open lyrics…', tip: 'An LRC file, which has the time of each line, or a text file with the words. You can also drop one here. It takes the place of the lyrics there are.' },
        { act: 'save', label: 'Save as LRC file', disabled: !lines.length, tip: 'The words with their times, as many music players show them' },
        { act: 'copyWords', label: 'Copy the words', disabled: !lines.length },
        { act: 'find', label: 'Find the lines in a recording…', disabled: !lines.some(isSung) || !hasRecordings(song), tip: 'Places the lines where the phrases of a recorded voice begin', sep: true },
        { act: 'add', label: 'Add other lyrics…', disabled: names.length >= MAX_LYRIC_SETS, tip: 'A song can have several, such as the words in two languages. You choose which one shows.', sep: true },
        ...(names.length ? [{ act: 'rename', label: `Rename “${names[shown]}”…` }] : []),
        { act: 'clear', label: names.length ? `Remove “${names[shown]}”` : 'Remove the lyrics', disabled: !lines.length && !names.length, tip: 'Takes all words and their times away. Undo brings them back.', sep: true },
      ]} />}
      {naming && <LyricNameBox {...naming} song={song} edits={edits} onAdded={() => setChosen('write')} onClose={() => setNaming(null)} />}
      {finder && <LineFinder {...finder} engine={engine} song={song} edits={edits} onDone={said => { setChosen('follow'); flash(said); }} onClose={() => setFinder(null)} />}
      {mode === 'follow' ? <LyricsShown key={shown} engine={engine} song={song} lines={lines} onTimes={() => setChosen('times')} />
        : mode === 'write' ? <LyricsText key={shown} lines={lines} edits={edits} onWrite={() => setChosen('write')} />
          : <LyricsTimes key={shown} engine={engine} song={song} lines={lines} edits={edits} />}
    </section>
  );
}
