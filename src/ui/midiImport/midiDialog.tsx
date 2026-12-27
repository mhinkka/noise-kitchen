// The dialog that opens a MIDI file: what the file holds, the instrument that plays each of its parts, and what a song
// cannot keep of it. From there it becomes a new song, which the assistant may then improve (improveChoice.tsx), or further tracks of the
// one at hand.
import { useEffect, useMemo, useRef, useState } from 'react';
import { GM_DRUMS, gmLabel } from '../../core/generalMidi';
import { isSung } from '../../core/lyrics';
import { addParts, MAX_LIVE_VOICES, songOfParts, voicesAtOnce, type MidiPart, type MidiSong } from '../../core/midiImport';
import { songEnd, type Song } from '../../core/song';
import { MAX_SONG_NAME } from '../../core/songShare';
import { secondsBetween } from '../../core/songTime';
import { tempoText } from '../../core/tempo';
import type { AssistantLoop } from '../ai/assistantLoop';
import type { Improvement } from '../ai/improver';
import { tipAttrs } from '../menuLists';
import { MidiPartList, MidiRemarks } from '../midiParts';
import { instrumentTip } from '../presetMenu';
import { useSettings } from '../settings';
import { minutes } from '../songDialog';
import { ImproveChoice, NO_ROOM, useImprovement } from './improveChoice';
import { MidiInstruments } from './instruments';

/** What is chosen for a part: whether it comes along, the key of its instrument, and whether the user chose that. */
interface Pick { on: boolean; key: string; byHand?: boolean }

/** A part's program and how much it plays, such as "41 · Violin, 240 notes". */
const aboutPart = (p: MidiPart) => `${p.gm === 'drums' ? GM_DRUMS : gmLabel(p.gm)}, ${p.notes.length.toLocaleString('en')} note${p.notes.length === 1 ? '' : 's'}`;

/** file: the MIDI file, worked out; name: the song's name to begin with. song: the one at hand. loop: the assistant's. onOpen takes the new song, and how to improve it if the user wants that; onAdd what is added to the one at hand. */
export function MidiDialog({ file, name: fileName, song, loop, onOpen, onAdd, onClose }: {
  file: MidiSong; name: string; song: Song; loop: AssistantLoop; onOpen(s: Song, improve?: Improvement): void; onAdd(add: (s: Song) => Song, tracks: number): void; onClose(): void;
}) {
  const instruments = useMemo(() => new MidiInstruments(), []);
  const { trackPalette } = useSettings();
  const [name, setName] = useState(fileName);
  // Words in an old text coding come out as nonsense, so the user sees the first of them and may leave them out
  const [sing, setSing] = useState(true), words = file.lyrics?.filter(isSung) ?? [];
  const [picks, setPicks] = useState<readonly Pick[]>(() => file.parts.map(p => ({ on: true, key: instruments.nearest(p.gm) })));
  const set = (i: number, change: Partial<Pick>) => setPicks(ps => ps.map((p, j) => (j === i ? { ...p, ...change } : p)));

  const openButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    openButton.current?.focus(); // so that keys no longer play the rack
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [onClose]);

  const tracks = useMemo(() => file.parts.flatMap((part, i) => {
    const played = picks[i].on && instruments.playing(part, picks[i].key);
    return played ? [{ played, origin: { gm: part.gm, byHand: !!picks[i].byHand } }] : [];
  }), [file, picks, instruments]);
  const played = useMemo(() => tracks.map(t => t.played), [tracks]);
  const whole = useMemo(() => songOfParts(file, fileName, file.parts.map(part => ({ part, instrument: { modules: [], cables: [] } }))), [file, fileName]);
  const heavy = useMemo(() => voicesAtOnce(played.map(p => p.part)) > MAX_LIVE_VOICES, [played]);

  const chosen = file.parts.flatMap((p, i) => (picks[i].on ? [{ p, c: instruments.get(picks[i].key) }] : []));
  const near = chosen.filter(({ p, c }) => c && c.gm !== p.gm).length;
  const remarks = [
    ...(near ? [`${near === 1 ? 'One part is' : `${near} parts are`} played by an instrument other than the file asks for, marked with ≈.`] : []),
    ...(heavy ? ['Many notes sound at once, which may be too much for this computer to play without crackling. Leave some parts out, or export the song as audio, which always works.'] : []),
    ...file.remarks,
  ];
  const none = !played.length, own = name.trim();

  const improvement = useImprovement(loop, 'midi', own);
  const open = () => {
    const made = songOfParts(sing ? file : { ...file, lyrics: undefined }, own, played, trackPalette);
    const how = improvement.plan(made, tracks.map(t => t.origin));
    if (how !== null) onOpen(made, how);
  };

  return (
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lib midi-open" role="dialog" aria-modal="true" aria-labelledby="midi-title">
        <header>
          <h2 id="midi-title">Import MIDI file</h2>
          <button className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <section className="lib-one">
          <div className="midi-name">
            <label htmlFor="midi-name">Name</label>
            <input id="midi-name" value={name} maxLength={MAX_SONG_NAME} autoComplete="off" placeholder="Untitled song" onChange={e => setName(e.target.value)} />
          </div>
          <p className="empty">{minutes(secondsBetween(whole, 0, songEnd(whole)))} · {tempoText(file)} · {file.beatsPerBar} beats to a bar{file.meters ? ` at the start, changing ${file.meters.length === 1 ? 'once' : `${file.meters.length} times`}` : ''}</p>
          {/* Above the parts, as a long list would hide it */}
          <ImproveChoice {...improvement.shown} />
          <MidiPartList noun="part" onTick={(on, i) => (i !== undefined ? set(i, { on }) : setPicks(ps => ps.map(p => ({ ...p, on }))))}
            rows={file.parts.map((p, i) => {
              const { on, key } = picks[i], c = instruments.get(key);
              return {
                key: String(i), name: p.name, about: aboutPart(p), on, mark: c && c.gm !== p.gm ? '≈' : '',
                choice: (
                  <select value={key} disabled={!on} aria-label={`Instrument for ${p.name}`} onChange={e => set(i, { key: e.target.value, byHand: true })}
                    {...(c ? tipAttrs(instrumentTip(c.name, c.value, { instrument: c.mine ? 'saved' : 'preset', name: c.name }, c.info)) : {})}>
                    {instruments.groups.map(g => (
                      <optgroup key={g.label} label={g.label}>{g.choices.map(x => <option key={x.key} value={x.key}>{x.name}</option>)}</optgroup>
                    ))}
                  </select>
                ),
              };
            })} />
          {words.length > 0 && (
            <label className="midi-words"><input type="checkbox" checked={sing} onChange={e => setSing(e.target.checked)} />
              <span>Lyrics, {words.length} {words.length === 1 ? 'line' : 'lines'}: <q dir="auto">{words.slice(0, 2).map(l => l.text).join(' / ')}</q> They come along in a new song.</span></label>
          )}
          <MidiRemarks remarks={remarks} />
        </section>
        <footer className="lib-foot">
          {improvement.noRoom && <p className="note bad" role="alert">{NO_ROOM}</p>}
          <div className="instbtns">
            <button ref={openButton} className="primary" disabled={none} onClick={open} title="In place of the song at hand. Undo brings that back.">{improvement.on ? 'Open as a new song and modify' : 'Open as a new song'}</button>
            <button disabled={none} onClick={() => onAdd(s => addParts(s, played, trackPalette), played.length)}
              title={`Adds these as further tracks, from the start of the song. They play at its tempo, ${Math.round(song.bpm * 10) / 10} bpm.`}>Add to this song</button>
          </div>
        </footer>
      </div>
    </div>
  );
}
