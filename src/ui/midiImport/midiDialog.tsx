// The dialog that opens a MIDI file: what the file holds, the instrument that plays each of its parts, and what a song
// cannot keep of it. From there it becomes a new song, or further tracks of the one at hand.
import { useEffect, useMemo, useRef, useState } from 'react';
import { GM_DRUMS, gmLabel } from '../../core/generalMidi';
import { addParts, MAX_LIVE_VOICES, songOfParts, voicesAtOnce, type MidiPart, type MidiSong } from '../../core/midiImport';
import { songEnd, type Song } from '../../core/song';
import { MAX_SONG_NAME } from '../../core/songShare';
import { secondsBetween } from '../../core/songTime';
import { tempoText } from '../../core/tempo';
import { tipAttrs } from '../dropMenu';
import { asChosen, instrumentTip } from '../presetMenu';
import { useSettings } from '../settings';
import { minutes } from '../songDialog';
import { MidiInstruments } from './instruments';

/** What is chosen for a part: whether it comes along, and the key of its instrument. */
interface Pick { on: boolean; key: string }

/** A part's program and how much it plays, such as "41 · Violin, 240 notes". */
const aboutPart = (p: MidiPart) => `${p.gm === 'drums' ? GM_DRUMS : gmLabel(p.gm)}, ${p.notes.length.toLocaleString('en')} note${p.notes.length === 1 ? '' : 's'}`;

/** file: the MIDI file, worked out; name: the song's name to begin with. song: the one at hand. onOpen takes the new song, onAdd what is added to the one at hand. */
export function MidiDialog({ file, name: fileName, song, onOpen, onAdd, onClose }: {
  file: MidiSong; name: string; song: Song; onOpen(s: Song): void; onAdd(add: (s: Song) => Song, tracks: number): void; onClose(): void;
}) {
  const instruments = useMemo(() => new MidiInstruments(), []);
  const { trackPalette } = useSettings();
  const [name, setName] = useState(fileName);
  const [picks, setPicks] = useState<readonly Pick[]>(() => file.parts.map(p => ({ on: true, key: instruments.nearest(p.gm) })));
  const set = (i: number, change: Partial<Pick>) => setPicks(ps => ps.map((p, j) => (j === i ? { ...p, ...change } : p)));

  const openButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    openButton.current?.focus(); // so that keys no longer play the rack
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [onClose]);

  const played = useMemo(() => file.parts.flatMap((part, i) => {
    const c = instruments.get(picks[i].key);
    return picks[i].on && c ? [{ part, instrument: asChosen(c.value, c.name, c.info) }] : [];
  }), [file, picks, instruments]);
  const whole = useMemo(() => songOfParts(file, fileName, file.parts.map(part => ({ part, instrument: { modules: [], cables: [] } }))), [file, fileName]);
  const heavy = useMemo(() => voicesAtOnce(played.map(p => p.part)) > MAX_LIVE_VOICES, [played]);

  const chosen = file.parts.flatMap((p, i) => (picks[i].on ? [{ p, c: instruments.get(picks[i].key) }] : []));
  const near = chosen.filter(({ p, c }) => c && c.gm !== p.gm).length;
  const remarks = [
    ...(near ? [`${near === 1 ? 'One part is' : `${near} parts are`} played by an instrument other than the file asks for, marked with ≈.`] : []),
    ...(heavy ? ['Many notes sound at once, which may be too much for this computer to play without crackling. Leave some parts out, or export the song as audio, which always works.'] : []),
    ...file.remarks,
  ];
  const all = picks.every(p => p.on), none = !played.length, own = name.trim();

  return (
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lib midi-open" role="dialog" aria-modal="true" aria-labelledby="midi-title">
        <header>
          <h2 id="midi-title">Open MIDI file</h2>
          <button className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <section className="lib-one">
          <div className="midi-name">
            <label htmlFor="midi-name">Name</label>
            <input id="midi-name" value={name} maxLength={MAX_SONG_NAME} autoComplete="off" placeholder="Untitled song" onChange={e => setName(e.target.value)} />
          </div>
          <p className="empty">{minutes(secondsBetween(whole, 0, songEnd(whole)))} · {tempoText(file)} · {file.beatsPerBar} beats to a bar</p>
          <label className="midi-all"><input type="checkbox" checked={all} ref={el => { if (el) el.indeterminate = !all && !none; }}
            onChange={() => setPicks(ps => ps.map(p => ({ ...p, on: !all })))} />{file.parts.length === 1 ? '1 part' : `All ${file.parts.length} parts`}</label>
          <ul className="midi-parts">
            {file.parts.map((p, i) => {
              const { on, key } = picks[i], c = instruments.get(key);
              return (
                <li key={i} className={on ? undefined : 'out'}>
                  <label><input type="checkbox" checked={on} onChange={e => set(i, { on: e.target.checked })} />
                    <span className="midi-part"><b>{p.name}</b><small>{aboutPart(p)}</small></span></label>
                  <span className="midi-near" aria-hidden="true">{c && c.gm !== p.gm ? '≈' : ''}</span>
                  <select value={key} disabled={!on} aria-label={`Instrument for ${p.name}`} onChange={e => set(i, { key: e.target.value })}
                    {...(c ? tipAttrs(instrumentTip(c.name, c.value, c.info)) : {})}>
                    {instruments.groups.map(g => (
                      <optgroup key={g.label} label={g.label}>{g.choices.map(x => <option key={x.key} value={x.key}>{x.name}</option>)}</optgroup>
                    ))}
                  </select>
                </li>
              );
            })}
          </ul>
          {remarks.length > 0 && <div className="note bad midi-remarks"><b>Good to know</b><ul>{remarks.map(r => <li key={r}>{r}</li>)}</ul></div>}
        </section>
        <footer className="lib-foot">
          <div className="instbtns">
            <button ref={openButton} className="primary" disabled={none} onClick={() => onOpen(songOfParts(file, own, played, trackPalette))} title="In place of the song at hand. Undo brings that back.">Open as a new song</button>
            <button disabled={none} onClick={() => onAdd(s => addParts(s, played, trackPalette), played.length)}
              title={`Adds these as further tracks, from the start of the song. They play at its tempo, ${Math.round(song.bpm * 10) / 10} bpm.`}>Add to this song</button>
          </div>
        </footer>
      </div>
    </div>
  );
}
