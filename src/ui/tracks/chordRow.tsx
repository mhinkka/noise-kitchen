// The song's chords, in a row of the ruler over the tracks: a press on a bar opens a box that puts a chord there, and chords can be
// dragged along the song. The rules are in core/chords.ts and core/chordTrack.ts.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Engine } from '../../audio/Engine';
import { ChordPlayer } from '../../audio/chordPlayer';
import { chordAt, CHORDS, CHORD_KINDS, chordName, chordPitches, chordRowText, chordsOfKey, makeChord, progressionIn, progressionsOf, type Chord, type ChordKind } from '../../core/chords';
import { CHORD_VEL, chordPlace, chordSpans, chordTrackOf, putChord, putChords, removeChord, shiftChord } from '../../core/chordTrack';
import { keyName, noteInKey, type SongKey } from '../../core/scales';
import { lastBarEnd, type Song } from '../../core/song';
import { likelySongKeys } from '../../core/songKey';
import { barBeat } from '../../core/songTime';
import { ModuleMenu } from '../moduleMenu';
import { NoteSelect } from '../noteSelect';
import { pressDrag } from './pressDrag';
import { RulerMarks, type StripView } from './rulerMarks';
import type { SongEdits } from './songEdits';

/** A place on the screen, and the beat it is about. */
interface At { x: number; y: number; beat: number }
/** The key that chords are offered of while nothing says another. */
const PLAIN_KEY: SongKey = { root: 0, scale: 'major' };

/** The row. song: the song as it is; strip.draft holds it with a drag's change. shownId: the track that lets chords be heard; write: puts them on a track as notes, if one can take them. */
export function ChordRow({ song, engine, shownId, edits, write, ...strip }: StripView & {
  song: Song; engine: Engine; shownId: string; edits: SongEdits; write?: { label: string; run(): void };
}) {
  const { zoom, view, draft } = strip, { shown } = draft, { key } = shown;
  const [open, setOpen] = useState<At | null>(null), [starting, setStarting] = useState<At | null>(null);
  const [copied, setCopied] = useState<Chord | null>(null);
  const [player] = useState(() => new ChordPlayer(engine));
  useEffect(() => () => player.stop(), [player]);
  const close = useCallback(() => setOpen(null), []), closeStart = useCallback(() => setStarting(null), []);

  const put = (beat: number, c: Chord) => {
    edits.change(s => putChord(s, beat, c), c.kind === 'none' ? 'Ended a chord' : `Set a chord to ${chordName(c, key)}`);
    const track = chordTrackOf(song, shownId);
    if (track) player.play(track.id, chordPitches(c), CHORD_VEL);
  };
  const remove = (beat: number) => edits.change(s => removeChord(s, beat), 'Removed a chord');
  const openAt = (x: number, y: number, beat: number) => setOpen({ x, y, beat: chordPlace(song, Math.max(0, beat)) });
  /** A press on the row itself, beside the names. */
  const down = (e: React.PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return;
    const beat = view.beatAt(e.clientX);
    pressDrag(e, { move: () => {}, click: p => openAt(p.clientX, p.clientY, beat), hold: (x, y) => openAt(x, y, beat) });
  };
  const spans = chordSpans(shown);
  // The menus stand beside the row, not in it, as React hands their presses on to what holds them
  return <>
    <div className="tl-chords" role="group" aria-label="Chords" tabIndex={0} onPointerDown={down}
      title="Click a bar to put a chord there. Drag a chord by its name to move it."
      onContextMenu={e => { e.preventDefault(); openAt(e.clientX, e.clientY, view.beatAt(e.clientX)); }}
      onKeyDown={e => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const b = e.currentTarget.getBoundingClientRect();
        openAt(b.left + 20, b.bottom, engine.transport.position());
      }}>
      {spans.map(c => c.kind !== 'none' && <i key={c.beat} style={{ left: c.beat * zoom, width: (c.end - c.beat) * zoom }} />)}
      <RulerMarks {...strip} className="tl-chord" move={shiftChord} moved="Moved a chord" onOpen={(x, y, beat) => setOpen({ x, y, beat })} onRemove={remove}
        marks={spans.map(c => ({
          beat: c.beat, text: c.kind === 'none' ? '–' : chordName(c, key), name: `${c.kind === 'none' ? 'No chord' : chordName(c, key)} from ${barBeat(c.beat, shown.beatsPerBar)}`,
          tip: `${c.kind === 'none' ? 'No chord' : `${chordName(c, key)} (${CHORDS[c.kind].label.toLowerCase()})`} from here on. Click to change it; drag to move it.`,
        }))} />
    </div>
    {open && <ChordBox key={open.beat} {...open} song={song} copied={copied} write={write} onPut={c => put(open.beat, c)} onRemove={() => remove(open.beat)}
      onCopy={setCopied} onStart={() => setStarting(open)} onClose={close} />}
    {starting && <ProgressionMenu {...starting} song={song} edits={edits} onClose={closeStart} />}
  </>;
}

/** The key whose chords are offered: the song's, or the likeliest from its notes. */
const useOfferedKey = (song: Song) => useMemo(() => song.key ?? likelySongKeys(song)[0] ?? PLAIN_KEY, [song]);

/** The box for the chord at a beat: the chords of the key, any other, and what else can be done there. It stays open, so that chords can be tried. */
function ChordBox({ x, y, beat, song, copied, write, onPut, onRemove, onCopy, onStart, onClose }: At & {
  song: Song; copied: Chord | null; write?: { label: string; run(): void };
  onPut(c: Chord): void; onRemove(): void; onCopy(c: Chord): void; onStart(): void; onClose(): void;
}) {
  const key = useOfferedKey(song), there = song.chords?.find(c => c.beat === beat), set = there?.kind === 'none' ? undefined : there;
  // What a change of one field starts from: the chord here, the one that sounds here, or the key's first
  const sounding = chordAt(song.chords, beat), from = set ?? (sounding && sounding.kind !== 'none' ? sounding : chordsOfKey(key)[0]);
  const name = (n: number) => noteInKey(n, key);
  const pick = (act: string) => {
    if (act === 'start') onStart();
    else if (act === 'copy') onCopy(makeChord(set!.root, set!.kind, set!.bass));
    else if (act === 'paste') onPut(copied!);
    else if (act === 'none') onPut(makeChord(0, 'none'));
    else if (act === 'write') write!.run();
    else onRemove();
  };
  return (
    <ModuleMenu x={x} y={y} title={`Chord from ${barBeat(beat, song.beatsPerBar)} on`} onClose={onClose} onPick={pick}
      items={[
        { act: 'start', label: 'Start from a progression…', sep: true },
        ...(set ? [{ act: 'copy', label: 'Copy the chord' }] : []),
        ...(copied ? [{ act: 'paste', label: `Paste ${chordName(copied, key)}` }] : []),
        ...(write && song.chords ? [{ act: 'write', label: write.label, sep: true }] : []),
        { act: 'none', label: 'No chord from here', disabled: there?.kind === 'none', sep: true },
        ...(there ? [{ act: 'remove', label: 'Remove', keys: 'Del' }] : []),
      ]}>
      <div className="tl-chordkey">{song.key ? `Chords of ${keyName(key)}` : `Chords of ${keyName(key)}, as no key is chosen`}</div>
      <div className="tl-chordpick">
        {chordsOfKey(key).map(c => {
          const on = !!set && set.root === c.root && set.kind === c.kind && set.bass === undefined;
          return <button key={c.root} className={on ? 'on' : undefined} aria-pressed={on} onClick={() => onPut(c)}>{chordName(c, key)}</button>;
        })}
      </div>
      <div className="tl-chordkey">Other chords</div>
      <div className="tl-keypick tl-chordother">
        <NoteSelect label="Root" value={set?.root} name={name} onChange={root => onPut(makeChord(root!, from.kind))} />
        <select aria-label="Kind" value={set?.kind ?? ''} onChange={e => onPut(makeChord(from.root, e.target.value as ChordKind, from.bass))}>
          {!set && <option value="" disabled>Kind</option>}
          {CHORD_KINDS.map(k => <option key={k} value={k}>{CHORDS[k].label}</option>)}
        </select>
        <NoteSelect label="Lowest note" value={set?.bass} none="Lowest: root" name={n => `Lowest: ${name(n)}`} onChange={bass => onPut(makeChord(from.root, from.kind, bass))} />
      </div>
    </ModuleMenu>
  );
}

/** Progressions in the key, one chord to a bar from a beat on. */
function ProgressionMenu({ x, y, beat, song, edits, onClose }: At & { song: Song; edits: SongEdits; onClose(): void }) {
  const key = useOfferedKey(song), longer = (lastBarEnd(song) ?? 0) > beat;
  // Chords further on are the user's own: they are only overwritten when asked to
  const [toEnd, setToEnd] = useState(longer && !song.chords?.some(c => c.beat > beat));
  return (
    <ModuleMenu x={x} y={y} title={`Progressions in ${keyName(key)}, from ${barBeat(beat, song.beatsPerBar)}`} items={[]} onPick={() => {}} onClose={onClose}>
      {longer && <label className="tl-chordend"><input type="checkbox" checked={toEnd} onChange={e => setToEnd(e.target.checked)} />Repeat to the end of the song</label>}
      <div className="tl-progs">
        {progressionsOf(key).map(p => (
          <button key={p.id} role="menuitem" onClick={() => { onClose(); edits.change(s => putChords(s, beat, progressionIn(p, key), toEnd), `Added the progression “${p.label}”`); }}>
            <b>{p.label}</b><small>{chordRowText(progressionIn(p, key), key)}</small>
          </button>
        ))}
      </div>
    </ModuleMenu>
  );
}
