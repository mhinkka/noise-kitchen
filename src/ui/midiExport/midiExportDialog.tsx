// The dialog that saves a song as a MIDI file: which tracks go into it, the General MIDI program that is to play each, and
// what such a file cannot keep of them. The rules are in core/midiExport.ts.
import { useEffect, useMemo, useRef, useState } from 'react';
import { hasLines } from '../../core/automation';
import type { GmProgram } from '../../core/generalMidi';
import { goesAlong, midiExportTracks, midiOfSong, type MidiExportTrack } from '../../core/midiExport';
import { isSung, withLyrics } from '../../core/lyrics';
import { FIRST_LYRICS, lyricNames, showLyrics, shownLyrics } from '../../core/lyricSets';
import { writeMidiFile } from '../../core/midiWrite';
import type { Song } from '../../core/song';
import { songName } from '../../core/songShare';
import { prepareDownloads, saveFile } from '../download';
import { fileName, type Note } from '../fileTab';
import { GmOptions, gmOf } from '../gmPicker';
import { LyricChoice } from '../lyrics/lyricChoice';
import { MidiPartList, MidiRemarks } from '../midiParts';

/** What is chosen for a track: whether it goes along, and its program. */
interface Pick { on: boolean; gm: GmProgram }

/** What there is to say of a track under its name. */
function aboutTrack(t: MidiExportTrack): string {
  const notes = t.notes ? `${t.notes.toLocaleString('en')} note${t.notes === 1 ? '' : 's'}` : 'No notes in its clips';
  return [notes, ...(t.onlyStarts && t.notes ? ['they only start its sequencers'] : []), ...(t.heard ? [] : ['silent in the mix'])].join(', ');
}

/** "Tops", "Tops and Acid", or "Tops and 2 others". */
const listed = (names: readonly string[]) => `“${names[0]}”${names.length > 2 ? ` and ${names.length - 1} others` : names[1] ? ` and “${names[1]}”` : ''}`;

/** The Save as MIDI file dialog for a song. */
export function MidiExportDialog({ song, onClose }: { song: Song; onClose(): void }) {
  const tracks = useMemo(() => midiExportTracks(song), [song]);
  const [picks, setPicks] = useState<readonly Pick[]>(() => tracks.map(t => ({ on: goesAlong(t), gm: t.gm })));
  const [note, setNote] = useState<Note | null>(null);
  const set = (i: number, change: Partial<Pick>) => setPicks(ps => ps.map((p, j) => (j === i ? { ...p, ...change } : p)));
  // Which lyrics go along: a MIDI file has room for one
  const named = lyricNames(song), names = named.length ? named : song.lyrics ? [FIRST_LYRICS] : [], [sing, setSing] = useState(() => (names.length ? Math.max(shownLyrics(song), 0) : -1));
  const sung = useMemo(() => (sing < 0 ? withLyrics(song, []) : showLyrics(song, sing)), [song, sing]);
  const made = useMemo(() => midiOfSong(sung, song.tracks.flatMap((track, i) => (picks[i].on ? [{ track, gm: picks[i].gm }] : []))), [sung, song, picks]);

  const saveButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    saveButton.current?.focus(); // so that keys no longer play the rack
    prepareDownloads();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [onClose]);

  const unknown = tracks.filter((t, i) => picks[i].on && !t.known && picks[i].gm === t.gm).length;
  const automated = song.tracks.some((t, i) => picks[i].on && hasLines(t.instrument));
  const sequenced = tracks.filter(t => t.sequenced).map(t => t.name);
  const words = sung.lyrics?.filter(isSung) ?? [], placed = words.filter(l => l.beat !== undefined).length;
  const remarks = [
    ...(placed ? [`The lyrics are in the file, for programs and keyboards that show them.${placed < words.length ? ` ${words.length - placed} of the ${words.length} lines have no time and are left out.` : ''}`] : words.length ? ['The lyrics have no times yet, so they are not in the file. Set them in Lyrics first.'] : []),
    ...(sequenced.length ? [`${listed(sequenced)} ${sequenced.length === 1 ? 'has' : 'have'} sequencers or arpeggiators. What they play is made by the modules and is not in the file, only the notes in clips are.`] : []),
    ...(unknown ? [`${unknown === 1 ? 'One track has an instrument' : `${unknown} tracks have instruments`} without a MIDI program, marked with ≈, so a piano stands in. Choose another here, or for good in Instrument properties.`] : []),
    ...(automated ? ['Some knobs follow lines along the song. Those are not in the file, as only the instruments of this app know what they mean.'] : []),
    ...made.remarks,
  ];
  const none = !picks.some(p => p.on);

  const save = async () => {
    const name = fileName(songName(song), 'song', '.mid');
    try {
      const saved = await saveFile(name, new Blob([writeMidiFile(made.file)], { type: 'audio/midi' }));
      setNote({ t: `Saved ${saved}.` });
    } catch (e) {
      console.error(e);
      setNote({ t: 'The file could not be saved: the browser may have blocked the download.', bad: true });
    }
  };

  return (
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lib midi-open" role="dialog" aria-modal="true" aria-labelledby="midi-save-title">
        <header>
          <h2 id="midi-save-title">Save as MIDI file</h2>
          <button className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <section className="lib-one">
          <p className="empty">For music programs and keyboards. The file holds the notes, the tempo and the mix, but not the sounds: whatever opens it plays each track with its own version of the instrument chosen here.</p>
          <MidiPartList noun="track" onTick={(on, i) => (i !== undefined ? set(i, { on }) : setPicks(ps => ps.map((p, j) => (tracks[j].notes ? { ...p, on } : p))))}
            rows={tracks.map((t, i) => ({
              key: t.id, name: t.name, about: aboutTrack(t), on: picks[i].on, mark: picks[i].on && !t.known && picks[i].gm === t.gm ? '≈' : '',
              locked: t.notes ? undefined : 'This track has no notes in its clips, and a MIDI file holds nothing else.',
              choice: <select value={picks[i].gm} disabled={!picks[i].on} aria-label={`MIDI program for ${t.name}`} onChange={e => set(i, { gm: gmOf(e.target.value) })}><GmOptions /></select>,
            }))} />
          {names.length > 0 && <LyricChoice label="Lyrics in the file" names={names} at={sing} none="None" onChange={setSing} />}
          <MidiRemarks remarks={remarks} />
        </section>
        <footer className="lib-foot">
          {note && <p className={'note' + (note.bad ? ' bad' : '')} role="status">{note.t}</p>}
          <div className="instbtns"><button ref={saveButton} className="primary" disabled={none} onClick={save}>Save file</button></div>
        </footer>
      </div>
    </div>
  );
}
