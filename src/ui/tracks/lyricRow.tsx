// The song's lyrics in a row of the ruler over the tracks: each line where it is sung. Lines are dragged along the song, reworded in a box,
// and put or taken away there. The rules are in core/lyrics.ts; the large view is ui/lyrics/.
import { useState } from 'react';
import type { Engine } from '../../audio/Engine';
import { addLyric, gapAt, isSung, MAX_LYRIC_TEXT, moveLyric, placeLine, rewordLyric, tidyBeat, unplaceLyric, withLyrics } from '../../core/lyrics';
import type { Song } from '../../core/song';
import { barBeat } from '../../core/songTime';
import { swung } from '../../core/swing';
import { snapTo } from '../../core/timeline';
import { ModuleMenu } from '../moduleMenu';
import { playSong } from '../playSong';
import { useFieldFocus } from './fieldFocus';
import { RulerMarks, Strip, type StripView } from './rulerMarks';
import type { SongEdits } from './songEdits';

/** What a rest shows, on the row as in the large view. */
const REST = '· · ·';
/** The most lines without a place that the box offers. */
const OFFERED = 6;

/** The row. song: as it is; strip.draft holds it with a drag's change. */
export function LyricRow({ song, engine, edits, ...strip }: StripView & { song: Song; engine: Engine; edits: SongEdits }) {
  const [open, setOpen] = useState<{ x: number; y: number; beat: number } | null>(null), { shown } = strip.draft;
  const remove = (beat: number) => edits.change(s => unplaceLyric(s, beat), 'Took the place of a line of the lyrics away');
  // The box stands beside the row, not in it, as React hands its presses on to what holds it
  return <>
    <Strip className="tl-lyrics" label="Lyrics" view={strip.view} position={() => engine.transport.position()} onOpen={(x, y, beat) => setOpen({ x, y, beat: tidyBeat(snapTo(beat, strip.grid)) })}
      title="Click to put a line of the lyrics there. Drag a line to move it.">
      <RulerMarks {...strip} className="tl-lyric" move={moveLyric} moved="Moved a line of the lyrics" onOpen={(x, y, beat) => setOpen({ x, y, beat })} onRemove={remove}
        marks={(shown.lyrics ?? []).flatMap(l => (l.beat === undefined ? [] : [{
          beat: l.beat, text: isSung(l) ? l.text : REST, name: isSung(l) ? `“${l.text}” from ${barBeat(l.beat, shown)}` : `Nobody sings from ${barBeat(l.beat, shown)}`,
          tip: `${isSung(l) ? l.text : 'Nobody sings from here'}\nClick to change it; drag to move it.`,
        }]))} />
    </Strip>
    {open && <LineBox key={open.beat} {...open} song={song} engine={engine} edits={edits} onRemove={() => remove(open.beat)} onClose={() => setOpen(null)} />}
  </>;
}

/** The box for a beat: the words of the line there, or what can be put there. */
function LineBox({ x, y, beat, song, engine, edits, onRemove, onClose }: { x: number; y: number; beat: number; song: Song; engine: Engine; edits: SongEdits; onRemove(): void; onClose(): void }) {
  const lines = song.lyrics ?? [], there = lines.find(l => l.beat === beat), { from, to } = gapAt(lines, beat), field = useFieldFocus();
  const waiting = there ? [] : lines.slice(from, to).map((l, i) => ({ l, index: from + i })).filter(({ l }) => isSung(l)).slice(0, OFFERED);
  const [text, setText] = useState(there?.text ?? ''), changed = there ? text !== there.text : !!text.trim();
  const write = () => {
    if (!changed) return;
    if (there) edits.change(s => rewordLyric(s, beat, text), 'Changed a line of the lyrics');
    else edits.change(s => addLyric(s, beat, text), 'Added a line to the lyrics');
  };
  const pick = (act: string) => {
    if (act === 'write') write();
    else if (act === 'rest') edits.change(s => addLyric(s, beat, ''), 'Put a rest into the lyrics');
    else if (act === 'play') playSong(engine, swung(beat, song.swing));
    else if (act === 'remove') onRemove();
    else edits.change(s => withLyrics(s, placeLine(s.lyrics ?? [], Number(act), beat).lines), 'Placed a line of the lyrics');
  };
  return (
    <ModuleMenu x={x} y={y} title={there ? `Sung from ${barBeat(beat, song)}` : `Lyrics from ${barBeat(beat, song)} on`} onClose={onClose} onPick={pick}
      items={[
        { act: 'write', label: there ? 'Change the words' : 'Add this line', keys: 'Enter', disabled: !changed },
        ...waiting.map(({ l, index }, i) => ({ act: String(index), label: `Put “${l.text.length > 40 ? `${l.text.slice(0, 38)}…` : l.text}” here`, sep: !i })),
        ...(there ? [] : [{ act: 'rest', label: 'Nobody sings from here', sep: true }]),
        { act: 'play', label: 'Play from here', sep: true },
        ...(there ? [{ act: 'remove', label: isSung(there) ? 'Take its place away' : 'Remove', keys: 'Del', tip: isSung(there) ? 'The words stay in the lyrics, without a time' : undefined }] : []),
      ]}>
      <div className="tl-lyricfield">
        <input ref={field} value={text} maxLength={MAX_LYRIC_TEXT} dir="auto" aria-label={there ? 'The words of this line' : 'A new line'} placeholder={there ? '' : 'A new line'} autoComplete="off"
          onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); write(); onClose(); } }} />
      </div>
    </ModuleMenu>
  );
}
