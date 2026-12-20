// The Song properties dialog, in two tabs. General: the song's name and description (applied as you type, and
// undone with Undo), its tracks, and the songs saved in this browser. Export / Import: song files and JSON. At the
// bottom, on both tabs: Save to browser, Share as a link and Export audio.
import { useEffect, useRef, useState } from 'react';
import { importSamples } from '../audio/samples';
import { instrumentName } from '../core/instrumentInfo';
import { trackName, type Song } from '../core/song';
import { MAX_SONG_NAME, partOf, secondsOf, songName } from '../core/songShare';
import { isExampleSong } from '../songs';
import { inEditor } from './codeEditor';
import { DescriptionField } from './descriptionField';
import { ResizeGrip } from './dialogResize';
import { prepareDownloads } from './download';
import { tipAttrs } from './dropMenu';
import { FileTab, type Note } from './fileTab';
import { useLiveField } from './liveField';
import { instrumentTip } from './presetMenu';
import { SavedItems } from './savedItems';
import { sameName } from './savedStore';
import { savedSongs, songFromFile, songToFile } from './songLibrary';
import { tabPanelProps, Tabs, type TabDef } from './tabs';

type Tab = 'general' | 'files';
const TABS: readonly TabDef<Tab>[] = [{ id: 'general', label: 'General' }, { id: 'files', label: 'Export / Import' }];

/** "3 tracks", with "1 track" for one. */
const trackCount = (s: Song) => `${s.tracks.length} track${s.tracks.length === 1 ? '' : 's'}`;

/** A time as minutes and seconds, such as "1:05". */
const minutes = (seconds: number) => `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`;

/** A few words on a song: its tracks, tempo, and how long its clips last. */
export function songSummary(s: Song) {
  const whole = partOf(s, 'song', 0);
  return [trackCount(s), `${Math.round(s.bpm)} bpm`, ...(whole ? [minutes(secondsOf(s, whole.to))] : [])].join(' · ');
}

/**
 * The Song properties dialog. onName and onDesc change the name and description (fresh: start a new undo step); onLoad replaces the
 * song. onShare and onExportAudio close this dialog and open the Share or Export audio dialog.
 */
export function SongDialog({ ctx, song, onName, onDesc, onLoad, onShare, onExportAudio, onClose }: {
  ctx: BaseAudioContext; song: Song; onName(name: string, fresh: boolean): void; onDesc(desc: string, fresh: boolean): void;
  onLoad(s: Song): void; onShare(): void; onExportAudio(): void; onClose(): void;
}) {
  const [note, setNote] = useState<Note | null>(null);
  const [tab, setTab] = useState<Tab>('general');
  const nameInput = useRef<HTMLInputElement>(null);
  const nameField = useLiveField(onName);
  const [saved, setSaved] = useState(() => savedSongs.read());
  const typed = song.name ?? '', name = typed.trim(), exists = saved.some(x => sameName(x.name, name)), example = isExampleSong(name);

  useEffect(() => {
    nameInput.current?.focus();
    nameInput.current?.select();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !inEditor(e.target)) onClose(); }; // in a code box, Esc is the editor's
    addEventListener('keydown', esc);
    prepareDownloads();
    return () => removeEventListener('keydown', esc);
  }, [onClose]);

  const save = () => {
    if (!name || example) return;
    setNote(savedSongs.save(name, song) ? { t: `Saved “${name}” in this browser.` }
      : { t: 'This browser would not store the song: its space may be full. Use Export file instead.', bad: true });
    setSaved(savedSongs.read());
  };
  const load = (s: Song) => { onLoad(s); onClose(); };
  const importText = async (text: string) => {
    const r = songFromFile(text);
    if ('error' in r) { setNote({ t: r.error, bad: true }); return; }
    if (r.samples) { setNote({ t: 'Loading samples…' }); await importSamples(ctx, r.samples); }
    load(r.song);
  };

  const general = (
    <>
      <form className="saveform instform" onSubmit={e => { e.preventDefault(); save(); }}>
        <label htmlFor="song-name">Name</label>
        <input id="song-name" ref={nameInput} value={typed} maxLength={MAX_SONG_NAME} autoComplete="off" placeholder="Untitled song" {...nameField} />
        <DescriptionField id="song-desc" title={name || 'Description'} desc={song.desc ?? ''} locked={example}
          placeholder="What it is, how it is made, what to try" onChange={onDesc} />
        <p className="empty">{example ? 'This is an example song. You can change its tracks freely; give it a name of your own to change its description, and to save it.'
          : 'The song is kept in this browser as you work. Save it under a name to come back to it after starting another.'}</p>
        <span className="instlabel">{songSummary(song)}</span>
        <ul className="song-tracks">
          {song.tracks.map(t => (
            <li key={t.id} style={{ '--trk': t.color } as React.CSSProperties} {...tipAttrs(instrumentTip(instrumentName(t.instrument), t.instrument))}>
              <b>{trackName(t)}</b>{t.name?.trim() && <span>{instrumentName(t.instrument)}</span>}
            </li>
          ))}
        </ul>
      </form>
      <SavedItems items={saved} onDelete={n => { savedSongs.remove(n); setSaved(savedSongs.read()); }} about={songSummary} onLoad={x => load({ ...x.value, name: x.name })}
        empty="Nothing saved yet. Songs you save appear here, in this browser only." />
    </>
  );
  const files = <FileTab noun="song" name={songName(song)} text={() => songToFile(song)} onImport={importText} say={setNote}
    about="Share a song, or keep it outside this browser, as a .json file. Its instruments go inside the file, with the samples you loaded." />;

  return (
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lib instprops" role="dialog" aria-modal="true" aria-labelledby="song-title">
        <header>
          <h2 id="song-title">Song properties</h2>
          <button className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <Tabs<Tab> tabs={TABS} value={tab} onChange={setTab} idBase="songprops" label="Song properties" />
        <section className="lib-one" {...tabPanelProps('songprops', tab)}>{tab === 'general' ? general : files}</section>
        <footer className="lib-foot">
          {note && <p className={'note' + (note.bad ? ' bad' : '')} role="status">{note.t}</p>}
          <div className="instbtns">
            <button className="primary" disabled={!name || example} onClick={save}
              title={!name ? 'Give the song a name first' : example ? 'Example songs keep their names. Give it one of your own to save it.' : exists ? `Replaces the copy of “${name}” saved in this browser` : 'Keeps this song in this browser, under its name'}>
              {exists ? 'Replace in browser' : 'Save to browser'}</button>
            <button onClick={onShare} title="A link that opens this song, with its instruments and notes, for anyone you send it to. Samples you loaded yourself are not included: export a file for those.">Share as a link…</button>
            <button onClick={onExportAudio} title="Renders the song to an audio file, faster than real time, without playing it.">Export audio…</button>
          </div>
        </footer>
        <ResizeGrip min={{ w: 380, h: 420 }} />
      </div>
    </div>
  );
}
