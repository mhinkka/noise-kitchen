// The Song properties dialog, in two tabs. General: the song's name, description and category (applied
// at once, and undone with Undo), its tracks, and the songs saved in this browser. Export / Import: song files and
// MIDI, copying, sharing as a link and exporting audio. At the bottom, on both tabs: Save and, for one that is saved, Delete.
import { useEffect, useRef, useState } from 'react';
import { importSamples } from '../audio/samples';
import { songCategories } from '../core/categories';
import { instrumentColor, instrumentName } from '../core/instrumentInfo';
import { trackName, type Song, type Track } from '../core/song';
import { MAX_SONG_NAME, partOf, songName } from '../core/songShare';
import { secondsBetween } from '../core/songTime';
import { tempoText } from '../core/tempo';
import { isExample } from '../songs';
import { CategoryPicker } from './categoryPicker';
import { songCategoryStore } from './categoryStore';
import { inEditor } from './codeEditor';
import { DeleteSavedButton } from './deleteButton';
import { deleteSaved } from './deletions';
import { DescriptionField } from './descriptionField';
import { ResizeGrip } from './dialogResize';
import { copySong } from './copyThing';
import { prepareDownloads } from './download';
import { tipAttrs } from './menuLists';
import { FileTab, type Note } from './fileTab';
import { useLiveField } from './liveField';
import { instrumentTip } from './presetMenu';
import type { InstrumentRef, SongRef } from './properties/tipOpens';
import { namesakeText, ReplaceMine } from './replaceMine';
import { SavedItems } from './savedItems';
import { sameName } from './savedStore';
import { savedSongs, songFromFile, songToFile } from './songLibrary';
import { loadedTakes } from './fileSamples';
import { Toggle } from './settingRows';
import { setSettings, useSettings } from './settings';
import { tabPanelProps, Tabs, type TabDef } from './tabs';

type Tab = 'general' | 'files';
const TABS: readonly TabDef<Tab>[] = [{ id: 'general', label: 'General' }, { id: 'files', label: 'Export / Import' }];

/** "3 tracks", with "1 track" for one. */
const trackCount = (s: Song) => `${s.tracks.length} track${s.tracks.length === 1 ? '' : 's'}`;

/** A time as minutes and seconds, such as "1:05". */
export const minutes = (seconds: number) => `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`;

/** A few words on a song: its tracks, tempo, and how long its clips last. */
export function songSummary(s: Song) {
  const whole = partOf(s, 'song', 0);
  return [trackCount(s), tempoText(s), ...(whole ? [minutes(secondsBetween(s, 0, whole.to))] : [])].join(' · ');
}

/**
 * The Song properties dialog. onName and onDesc change the name and description (fresh: start a new undo step), and onCategory the category; onOwn makes an example the user's own song under its name; onLoad replaces the
 * song: without it, this is not the song worked on but a copy of another (properties/storedDialogs.tsx), whose changes only Save keeps. of: where the song is found; onInstrument opens the properties of the instrument of one of its tracks. onMidi asks for a MIDI file and opens it. onSaveMidi, onShare and onExportAudio close this dialog and open their own.
 */
export function SongDialog({ ctx, song, of, onInstrument, onName, onOwn, onDesc, onCategory, onLoad, onMidi, onSaveMidi, onShare, onExportAudio, onClose }: {
  ctx: BaseAudioContext; song: Song; of: SongRef; onInstrument(which: InstrumentRef): void; onName(name: string, fresh: boolean): void; onOwn(): void; onDesc(desc: string, fresh: boolean): void; onCategory(category: string): void;
  onLoad?(s: Song): void; onMidi?(): void; onSaveMidi(): void; onShare(): void; onExportAudio(): void; onClose(): void;
}) {
  const [note, setNote] = useState<Note | null>(null), { smallFiles } = useSettings();
  const [tab, setTab] = useState<Tab>('general');
  const nameInput = useRef<HTMLInputElement>(null);
  const nameField = useLiveField(onName);
  const [saved, setSaved] = useState(() => savedSongs.read());
  const typed = song.name ?? '', name = typed.trim(), example = isExample(song);
  /** The user's own saved under this name, if any. An example is not that one, though it may replace it. */
  const namesake = saved.find(x => sameName(x.name, name)), mine = example ? undefined : namesake, exists = !!mine;

  useEffect(() => {
    nameInput.current?.focus();
    nameInput.current?.select();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !inEditor(e.target)) onClose(); }; // in a code box, Esc is the editor's
    addEventListener('keydown', esc);
    prepareDownloads();
    return () => removeEventListener('keydown', esc);
  }, [onClose]);

  const keep = () => {
    const kept = savedSongs.save(name, song);
    setNote(kept ? { t: `Saved “${name}” in this browser.` } : { t: 'This browser would not store the song: its space may be full. Use Export file instead.', bad: true });
    setSaved(savedSongs.read());
    return kept;
  };
  const save = () => { if (name && !example) keep(); };
  /** Saves an example over the user's own song of the same name, which it is from then on. */
  const replaceMine = () => { if (keep()) onOwn(); };
  const forget = (n: string) => {
    const gone = deleteSaved(savedSongs, n);
    setSaved(savedSongs.read());
    setNote(gone ? { t: `Deleted “${n}” from this browser. Undo brings it back.${onLoad ? ' The song stays open until you open another.' : ''}` } : { t: 'This browser would not let the page change its stored data.', bad: true });
  };
  const load = (s: Song) => { onLoad?.(s); onClose(); };
  const importText = async (text: string) => {
    const r = songFromFile(text);
    if ('error' in r) { setNote({ t: r.error, bad: true }); return; }
    if (r.samples) { setNote({ t: 'Loading samples…' }); await importSamples(ctx, r.samples); }
    load(r.song);
  };

  /** The bar in an instrument's colour, before its name. */
  const bar = (t: Track) => <i className="pm-bar pm-inline" style={{ background: instrumentColor(t.instrument) }} />;
  const general = (
    <>
      <form className="saveform instform" onSubmit={e => { e.preventDefault(); save(); }}>
        <label htmlFor="song-name">Name</label>
        <input id="song-name" ref={nameInput} value={typed} maxLength={MAX_SONG_NAME} autoComplete="off" placeholder="Untitled song" {...nameField} />
        <DescriptionField id="song-desc" title={name || 'Description'} desc={song.desc ?? ''} locked={example}
          placeholder="What it is, how it is made, what to try" onChange={onDesc} />
        <label htmlFor="song-cat">Category</label>
        <CategoryPicker store={songCategoryStore} id="song-cat" value={song.category ?? ''} disabled={example} onChange={onCategory} />
        <p className="empty">{example && namesake ? namesakeText('an example song', 'song')
          : example ? 'This is an example song. You can change its tracks freely; give it a name of your own to change its description and category, and to save it.'
          : !onLoad ? 'This is not the song you are working on, which stays as it is. What you change here is kept when you press Save.'
          : 'The song is kept in this browser as you work. Save it under a name to come back to it after starting another.'}</p>
        <span className="instlabel">{songSummary(song)}</span>
        <ul className="prop-list song-tracks">
          {song.tracks.map((t, at) => {
            const which: InstrumentRef = { instrument: 'in', of, at };
            return <li key={t.id} style={{ '--trk': t.color } as React.CSSProperties}><button type="button" onClick={() => onInstrument(which)} {...tipAttrs(instrumentTip(instrumentName(t.instrument), t.instrument, which))}>
              <b>{!t.name?.trim() && bar(t)}{trackName(t)}</b>{t.name?.trim() && <span>{bar(t)}{instrumentName(t.instrument)}</span>}
            </button></li>;
          })}
        </ul>
      </form>
      {onLoad && <SavedItems items={saved} onDelete={forget} about={songSummary} color={s => songCategories.color(s.category)} onLoad={x => load({ ...x.value, name: x.name })}
        empty="Nothing saved yet. Songs you save appear here, in this browser only." />}
    </>
  );
  const files = <FileTab noun="song" name={songName(song)} text={() => songToFile(song, smallFiles)} onImport={onLoad && importText} onCopy={() => copySong(song)} say={setNote}
    options={loadedTakes(song).length > 0 && <Toggle label="Leave out what no clip plays" value={smallFiles} onChange={on => setSettings({ smallFiles: on })}
      help="The file holds only the parts of recordings that the song needs, with a second around each, so it is smaller. The recordings in this browser stay whole. Turn it off to keep everything that was trimmed away." />}
    about="Share a song, or keep it outside this browser, as a .json file. Its instruments go inside the file, with the samples you loaded. A MIDI file is for other music programs: it holds the notes, but not the sounds.">
    {onMidi && <button onClick={() => onMidi()}>Import MIDI or tracker file…</button>}
    <button onClick={onSaveMidi}>Save as MIDI file…</button>
    <button onClick={onShare} title="A link that opens this song, with its instruments and notes, for anyone you send it to. Samples you loaded yourself are not included: export a file for those.">Share as a link…</button>
    <button onClick={onExportAudio} title="Renders the song to an audio file, faster than real time, without playing it.">Export audio…</button>
  </FileTab>;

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
              Save</button>
            {example && namesake && <ReplaceMine noun="song" name={namesake.name} onReplace={replaceMine} />}
            {mine && <DeleteSavedButton key={mine.name} remove={{ name: mine.name, run: () => forget(mine.name) }} />}
          </div>
        </footer>
        <ResizeGrip min={{ w: 380, h: 420 }} />
      </div>
    </div>
  );
}
