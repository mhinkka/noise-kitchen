// The Export audio dialog for a song: renders all of it, its loop, or its first bars, with every track as it is mixed.
import { useState } from 'react';
import { renderSong } from '../audio/offline';
import { flatten } from '../core/subpatch';
import { activeLoop, trackLevels, type Song } from '../core/song';
import { partOf, songName, type SongPart } from '../core/songShare';
import { secondsBetween } from '../core/songTime';
import { loadSongExport, MAX_BARS, MAX_SECONDS, MAX_TAIL, saveSongExport, type SongExportSettings } from './exportSettings';
import { RenderDialog } from './renderDialog';

/** Whether any track would be heard: one that is on, not silenced in the mix, with an AUDIO module. */
function sounds(s: Song) {
  const gains = new Map(trackLevels(s).map(l => [l.id, l.gain]));
  return s.tracks.some(t => !t.off && gains.get(t.id)! > 0 && flatten(t.instrument).modules.some(m => m.type === 'audio' && !m.bypass));
}

/** The Export audio dialog for a song, rendered at sampleRate. */
export function SongExportDialog({ song, sampleRate, onClose }: { song: Song; sampleRate: number; onClose(): void }) {
  // Every choice is kept as it is made, so the dialog opens with the same ones next time
  const [chosen, setChosen] = useState(loadSongExport);
  const choose = (x: Partial<SongExportSettings>) => { const next = { ...chosen, ...x }; setChosen(next); saveSongExport(next); };
  const { bars, tail } = chosen;
  const whole = partOf(song, 'song', bars), loop = activeLoop(song);
  // While the song lacks the part chosen, the nearest one stands in, without forgetting the choice
  const part: SongPart = partOf(song, chosen.part, bars) || chosen.part === 'bars' ? chosen.part : whole ? 'song' : 'bars';
  const range = partOf(song, part, bars);
  const played = range ? secondsBetween(song, range.from, range.to) : 0;
  const tooLong = played + tail > MAX_SECONDS;
  const inBars = (beats: number) => { const n = Math.round(beats / song.beatsPerBar * 100) / 100; return `${n} bar${n === 1 ? '' : 's'}`; };

  return (
    <RenderDialog title="Export song" noun="song" name={songName(song)} sampleRate={sampleRate} onClose={onClose} seconds={tooLong ? 0 : played}
      render={o => renderSong(song, { ...range!, tail }, o)}
      about="Renders the song to a file without playing it, usually many times faster than real time. Every track sounds as it does when you press Play, with its volume, pan, mute and solo."
      length={busy => (
        <>
          <label>Part <select value={part} disabled={busy} onChange={e => choose({ part: e.target.value as SongPart })}>
            <option value="song" disabled={!whole}>{whole ? `Whole song (${inBars(whole.to)})` : 'Whole song (no clips yet)'}</option>
            <option value="loop" disabled={!loop}>{loop ? `The loop (${inBars(loop.end - loop.start)})` : 'The loop (off)'}</option>
            <option value="bars">From the start</option>
          </select></label>
          {part === 'bars' && <label>Length <input type="number" min={1} max={MAX_BARS} value={bars || ''} disabled={busy}
            onChange={e => choose({ bars: Math.min(MAX_BARS, Math.max(0, Math.round(Number(e.target.value)))) })} /> bars</label>}
          <label data-tip="How long the file goes on after the last note, for echoes and releases to fade. Set 0 for a loop that repeats without a gap.">Ring out <input type="number" min={0} max={MAX_TAIL} step={0.5} value={tail} disabled={busy}
            onChange={e => choose({ tail: Math.min(MAX_TAIL, Math.max(0, Number(e.target.value) || 0)) })} /> seconds</label>
        </>
      )}>
      {() => (
        <>
          {range && <p className={tooLong ? 'note bad' : 'empty'}>{tooLong
            ? `That is ${Math.round((played + tail) / 6) / 10} minutes, and a file can be at most ${MAX_SECONDS / 60}. Export it in parts: set a loop on the timeline and choose The loop.`
            : `The file will be ${Math.round((played + tail) * 10) / 10} seconds long.`}</p>}
          {!sounds(song) && <p className="note bad">No track can be heard: each is off, muted or turned down, or has no AUDIO module. The file would be silent.</p>}
        </>
      )}
    </RenderDialog>
  );
}
