// The Present view, in place of the tracks and the instrument: the lyrics following the song over a visualizer, each of which can be left out, and where the lyrics are made,
// as text to write and with the time of each line to set. The rules are in core/lyrics.ts. See decisions 175 and 180.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Engine } from '../../audio/Engine';
import { isSung, type LyricLine } from '../../core/lyrics';
import { lyricNames, MAX_LYRIC_SETS, removeLyrics, showLyrics, shownLyrics } from '../../core/lyricSets';
import type { Song } from '../../core/song';
import { VISUALIZERS } from '../../core/visualizers';
import { ModuleMenu } from '../moduleMenu';
import { NamedChoice } from '../namedChoice';
import { playOrStop } from '../playSong';
import { LYRIC_SIZE, setSettings, useSettings } from '../settings';
import { SongPlace } from '../songPlace';
import { leavePresent } from '../splitView';
import type { SongEdits } from '../tracks/songEdits';
import { LineFinder, hasRecordings } from '../lyrics/lineFinder';
import { LYRIC_ACCEPT, useLyricFiles } from '../lyrics/lyricFiles';
import { LyricNameBox } from '../lyrics/lyricNameBox';
import { useSongCount } from '../otherSong';
import { LyricsShown } from '../lyrics/lyricsShown';
import { LyricsText } from '../lyrics/lyricsText';
import { LyricsTimes } from '../lyrics/lyricsTimes';
import { Backdrop } from './backdrop';
import { useIdle } from './idleWatch';
import { useScreenAwake } from './screenAwake';
import { useFullScreen } from './useFullScreen';

/** What the view does: shows the song, or one of the two ways to make its lyrics; and what each button says. */
const MODES = [
  { id: 'show', label: 'Show', tip: 'The words follow the song as it plays, over a picture that moves with it. Click a line to play from there.' },
  { id: 'write', label: 'Write lyrics', tip: 'Write, paste or correct the words' },
  { id: 'times', label: 'Set the times', tip: 'Say when each line is sung, by tapping along with the song' },
] as const;
type Mode = (typeof MODES)[number]['id'];
/** No lyrics: the same list each time, so that nothing is drawn again for it. */
const NONE: readonly LyricLine[] = [];

/** The view. flash: shows a message. */
export function PresentView({ engine, song, edits, flash }: { engine: Engine; song: Song; edits: SongEdits; flash(msg: string): void }) {
  const lines = song.lyrics ?? NONE, { lyricSize, presentLyrics, visualizer } = useSettings();
  const [chosen, setChosen] = useState<Mode>('show'), mode = lines.length || chosen === 'write' ? chosen : 'show', words = presentLyrics && !!lines.length;
  const songCount = useSongCount(song); // so that lyrics scrolled by hand follow again in another song
  const [full, setFull] = useFullScreen(), stage = useRef<HTMLDivElement>(null);
  useScreenAwake(engine);
  // Off the button that opened it, which would take Space for itself: now it plays the song
  useEffect(() => { if (full) stage.current?.focus({ preventScroll: true }); }, [full]);
  /** Goes to where the lyrics are made, which is not for an audience: so not in full screen. */
  const edit = (m: Mode) => { setFull(false); setChosen(m); };
  /** Shows the words following the song. */
  const follow = () => { setChosen('show'); setSettings({ presentLyrics: true }); };
  const files = useLyricFiles(song, edits, flash, timed => { if (timed) follow(); else edit('write'); }), picker = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null), [finder, setFinder] = useState<{ x: number; y: number } | null>(null);
  const names = lyricNames(song), shown = shownLyrics(song), [naming, setNaming] = useState<{ x: number; y: number; adding: boolean } | null>(null);
  const { transport } = engine, playing = useSyncExternalStore(transport.subscribe, () => transport.playing);
  const bar = useRef<HTMLDivElement>(null), hidden = useIdle(full && playing, bar);
  // Off a button that hides, or Space would go nowhere
  useEffect(() => { if (hidden && bar.current?.contains(document.activeElement)) stage.current?.focus({ preventScroll: true }); }, [hidden]);
  const pick = (act: string) => {
    if (act === 'open') picker.current?.click();
    else if (act === 'save') void files.save();
    else if (act === 'copyWords') void files.copy();
    else if (act === 'find') setFinder(menu);
    else if (act === 'add' || act === 'rename') { if (menu) setNaming({ ...menu, adding: act === 'add' }); }
    else edits.change(removeLyrics, names.length ? `Removed the lyrics “${names[shown]}”` : 'Removed the lyrics');
  };
  return (
    <section className={'ly' + (full ? ' ly-full' : '') + (hidden ? ' ly-idle' : '')} aria-label="Present" {...files.drop}>
      <div ref={bar} className="ly-bar">
        {!full && (
          <span className="ly-modes" role="group" aria-label="Show the song, or make its lyrics">
            {MODES.map(m => (
              <button key={m.id} className={m.id === mode ? 'on' : ''} aria-pressed={m.id === mode} disabled={!lines.length && m.id === 'times'} title={lines.length || m.id !== 'times' ? m.tip : 'Write or paste the words first'} onClick={() => setChosen(m.id)}>{m.label}</button>
            ))}
          </span>
        )}
        {names.length > 0 ? (
          <NamedChoice label="Lyrics" names={names} at={mode === 'show' && !presentLyrics ? -1 : shown} none={mode === 'show' ? 'None' : undefined} onChange={i => {
            if (mode === 'show') setSettings({ presentLyrics: i >= 0 });
            if (i >= 0 && i !== shown) edits.change(s => showLyrics(s, i), `Showed the lyrics “${names[i]}”`);
          }} />
        ) : mode === 'show' && (
          <button className={'ly-switch' + (words ? ' on' : '')} aria-pressed={words} disabled={!lines.length} title={lines.length ? 'Shows the words of the song' : 'This song has no lyrics yet'} onClick={() => setSettings({ presentLyrics: !presentLyrics })}><i className="swled" />Lyrics</button>
        )}
        {mode === 'show' && <NamedChoice label="Visualizer" names={VISUALIZERS.map(v => v.name)} at={VISUALIZERS.findIndex(v => v.id === visualizer)} none="None" tip="A picture that moves with the music" onChange={i => setSettings({ visualizer: VISUALIZERS[i]?.id ?? 'off' })} />}
        {mode === 'show' && words && (
          <label className="ly-size">Size
            <input type="range" {...LYRIC_SIZE} step={0.1} value={lyricSize} aria-label="Size of the lyrics" onChange={e => setSettings({ lyricSize: +e.target.value })} />
          </label>
        )}
        <span className="ly-right">
        {full && <><button onClick={() => playOrStop(engine)}>{playing ? 'Stop' : 'Play'}</button><SongPlace engine={engine} song={song} edits={edits} /></>}
        {!full && <button aria-haspopup="menu" aria-expanded={!!menu} title="Open and save lyrics as files, and more" onClick={e => { const b = e.currentTarget.getBoundingClientRect(); setMenu({ x: b.left, y: b.bottom + 4 }); }}>File ▾</button>}
        <button aria-pressed={full} className={full ? 'on' : ''} onClick={() => { setChosen('show'); setFull(!full); }} title={full ? 'Back to the app (Esc)' : 'Fills the whole screen, to be seen from afar'}>{full ? 'Leave full screen' : 'Full screen'}</button>
        {!full && <button className="ly-close" onClick={leavePresent} aria-label="Close Present" title="Back to the tracks and the instrument">×</button>}
        </span>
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
      {naming && <LyricNameBox {...naming} song={song} edits={edits} onAdded={() => edit('write')} onClose={() => setNaming(null)} />}
      {finder && <LineFinder {...finder} engine={engine} song={song} edits={edits} onDone={said => { follow(); flash(said); }} onClose={() => setFinder(null)} />}
      {mode === 'show' ? (
        <div ref={stage} tabIndex={-1} className={'ly-stage' + (words ? '' : ' wordless')}>
          {visualizer !== 'off' && <Backdrop key={visualizer} id={visualizer} engine={engine} song={song} />}
          {words ? <LyricsShown key={`${shown}/${songCount}`} engine={engine} song={song} lines={lines} onTimes={() => edit('times')} />
            : !lines.length ? !full && <p className="ly-note">This song has no lyrics yet. <button onClick={() => setChosen('write')}>Write or paste them</button></p>
              : visualizer === 'off' && <p className="ly-note">Nothing shows now: switch on the lyrics or a visualizer.</p>}
        </div>
      )
        : mode === 'write' ? <LyricsText key={shown} lines={lines} edits={edits} onWrite={() => setChosen('write')} />
          : <LyricsTimes key={shown} engine={engine} song={song} lines={lines} edits={edits} />}
    </section>
  );
}
