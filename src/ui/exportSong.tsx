// The Export audio dialog for a song: renders all of it, its loop, or its first bars, with every track as it is mixed.
import { barOfBeat } from '../core/bars';
import { useState } from 'react';
import { renderSong } from '../audio/offline';
import { activeLoop, type Song } from '../core/song';
import { partOf, songName, stemsOf, type SongPart } from '../core/songShare';
import { secondsBetween } from '../core/songTime';
import { loadSongExport, MAX_BARS, MAX_SECONDS, MAX_TAIL, saveSongExport, type SongExportSettings } from './exportSettings';
import { RenderDialog } from './renderDialog';

/** The Export audio dialog for a song, rendered at sampleRate. */
export function SongExportDialog({ song, sampleRate, onClose }: { song: Song; sampleRate: number; onClose(): void }) {
  // Every choice is kept as it is made, so the dialog opens with the same ones next time
  const [chosen, setChosen] = useState(loadSongExport);
  const choose = (x: Partial<SongExportSettings>) => { const next = { ...chosen, ...x }; setChosen(next); saveSongExport(next); };
  const { bars, tail } = chosen, stems = stemsOf(song);
  const whole = partOf(song, 'song', bars), loop = activeLoop(song);
  // While the song lacks the part chosen, the nearest one stands in, without forgetting the choice
  const part: SongPart = partOf(song, chosen.part, bars) || chosen.part === 'bars' ? chosen.part : whole ? 'song' : 'bars';
  const range = partOf(song, part, bars);
  const played = range ? secondsBetween(song, range.from, range.to) : 0;
  const tooLong = played + tail > MAX_SECONDS;
  const inBars = (from: number, to: number) => { const n = Math.round((barOfBeat(song, to) - barOfBeat(song, from)) * 100) / 100; return `${n} bar${n === 1 ? '' : 's'}`; };

  return (
    <RenderDialog title="Export song" noun="song" name={songName(song)} sampleRate={sampleRate} onClose={onClose} seconds={tooLong ? 0 : played} part={JSON.stringify([range, tail])}
      render={o => renderSong(song, { ...range!, tail }, o)}
      takes={chosen.stems && stems.length ? stems.map(s => ({ name: s.name, render: o => renderSong(s.song, { ...range!, tail }, o) })) : undefined}
      about="Renders the song to a file without playing it, usually many times faster than real time. Every track sounds as it does when you press Play, with its volume, pan, mute and solo."
      length={busy => (
        <>
          <label>Part <select value={part} disabled={busy} onChange={e => choose({ part: e.target.value as SongPart })}>
            <option value="song" disabled={!whole}>{whole ? `Whole song (${inBars(0, whole.to)})` : 'Whole song (no clips yet)'}</option>
            <option value="loop" disabled={!loop}>{loop ? `The loop (${inBars(loop.start, loop.end)})` : 'The loop (off)'}</option>
            <option value="bars">From the start</option>
          </select></label>
          {part === 'bars' && <label>Length <input type="number" min={1} max={MAX_BARS} value={bars || ''} disabled={busy}
            onChange={e => choose({ bars: Math.min(MAX_BARS, Math.max(0, Math.round(Number(e.target.value)))) })} /> bars</label>}
          <label data-tip="How long the file goes on after the last note, for echoes and releases to fade. Set 0 for a loop that repeats without a gap.">Ring out <input type="number" min={0} max={MAX_TAIL} step={0.5} value={tail} disabled={busy}
            onChange={e => choose({ tail: Math.min(MAX_TAIL, Math.max(0, Number(e.target.value) || 0)) })} /> seconds</label>
          <label data-tip="A file for each track that is heard, all equally long, to mix or work on in another program. They are saved together in one ZIP file. Without this, one file holds the whole mix.">
            <input type="checkbox" checked={chosen.stems} disabled={busy} onChange={e => choose({ stems: e.target.checked })} /> Each track as its own file</label>
        </>
      )}>
      {() => (
        <>
          {range && <p className={tooLong ? 'note bad' : 'empty'}>{tooLong
            ? `That is ${Math.round((played + tail) / 6) / 10} minutes, and a file can be at most ${MAX_SECONDS / 60}. Export it in parts: set a loop on the timeline and choose The loop.`
            : `${chosen.stems && stems.length ? `The ${stems.length === 1 ? 'one file' : `${stems.length} files`}` : 'The file'} will be ${Math.round((played + tail) * 10) / 10} seconds long.`}</p>}
          {!stems.length && <p className="note bad">No track can be heard: each is off, muted or turned down, or has neither an AUDIO module nor a recording. The file would be silent.</p>}
        </>
      )}
    </RenderDialog>
  );
}
