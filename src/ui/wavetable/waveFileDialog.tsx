// Asks how to read a WAV file as a wavetable: how long each wave in it is. The file often says so, or its length does, but nobody can be sure.
import { useMemo, useState } from 'react';
import { FRAME_SIZES, framesIn, guessSize, MAX_LOADED, MAX_SIZE } from '../../core/wavetableFrom';
import type { WavSound } from '../../core/wavFile';
import { SmallDialog } from '../smallDialog';

/** How many of its waves are shown, and with how many points. */
const SHOWN = 8, POINTS = 120;

/** One wave of the file. */
function Wave({ x, from, size }: { x: Float32Array; from: number; size: number }) {
  const at = (i: number) => x[from + Math.min(size - 1, Math.floor((i * size) / POINTS))];
  return <span className="wt-frame"><svg viewBox={`0 -1.1 ${POINTS} 2.2`} preserveAspectRatio="none" aria-hidden="true"><polyline points={Array.from({ length: POINTS }, (_, i) => `${i},${(-at(i)).toFixed(3)}`).join(' ')} /></svg></span>;
}

/** The dialog. onUse: takes the length of a frame. */
export function WaveFileDialog({ name, wav, onUse, onSound, onClose }: { name: string; wav: WavSound; onUse(size: number): void; onSound(): void; onClose(): void }) {
  const [x] = wav.channels, guess = useMemo(() => guessSize(wav), [wav]), [size, setSize] = useState(guess.size);
  const sizes = [...new Set([...FRAME_SIZES.filter(s => s <= x.length), guess.size, ...(x.length <= MAX_SIZE ? [x.length] : [])])].sort((a, b) => a - b);
  const { there, used } = framesIn(x.length, size), left = x.length - there * size, n = Math.min(SHOWN, used);
  return (
    <SmallDialog id="wt-file" title="Open a wavetable" onCancel={onClose} buttons={<><button onClick={onClose}>Cancel</button><button className="primary" onClick={() => onUse(size)}>Open</button></>}>
      <p>“{name}”{guess.sure ? '' : ' does not look like a wavetable: its length fits none that is usual. For a voice or an instrument, make one from a recording instead.'}</p>
      <label className="tl-transpose">Each wave is
        <select autoFocus value={size} onChange={e => setSize(Number(e.target.value))}>
          {sizes.map(s => <option key={s} value={s}>{s} samples{s === x.length ? ', the whole file' : ''}</option>)}
        </select>
      </label>
      <div className="wt-frames wt-look">{Array.from({ length: n }, (_, i) => <Wave key={i} x={x} size={size} from={Math.round((i * (used - 1)) / Math.max(1, n - 1)) * size} />)}</div>
      <p className="empty">{used} {used === 1 ? 'wave' : 'waves'}{there > used ? `, as only the first ${MAX_LOADED} are used` : ''}{left ? `; ${left} samples at the end are left out` : ''}. Each picture should begin and end at the same height: if they look cut off, try another length.</p>
      {!guess.sure && <button onClick={onSound}>From a recording…</button>}
    </SmallDialog>
  );
}
