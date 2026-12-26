// Makes a wavetable of a recording: choose a sample, the part of it and how many frames; the waves found are shown before they are used.
import { useEffect, useRef, useState } from 'react';
import { zoneSounds } from '../../audio/zoneSounds';
import { loadedTables } from '../../audio/loadedTables';
import { clamp, noteName } from '../../core/params';
import { MAX_FRAMES, shapeOf, type Frame } from '../../core/waveFrame';
import type { FoundFrames } from '../../core/wavetableFrom';
import { usePanel } from '../context';
import { SamplePicker } from '../samples/samplePicker';
import { SmallDialog } from '../smallDialog';
import { peaksOf } from '../tracks/takePeaks';

/** How many columns the picture of the sample has. */
const COLUMNS = 300;
/** The shortest part, in seconds: less has no note to find. */
const SHORTEST = 0.05;

/** A sample as it is shown: its length, and the outline of its wave. */
interface Shown { id: string; secs: number; outline: string }

function outlineOf(b: AudioBuffer): string {
  const { values, bins } = peaksOf(Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c)), b.sampleRate), top: string[] = [], low: string[] = [];
  for (let i = 0; i < COLUMNS; i++) {
    const from = Math.floor((i * bins) / COLUMNS), to = Math.max(from + 1, Math.floor(((i + 1) * bins) / COLUMNS));
    let lo = 0, hi = 0;
    for (let k = from; k < Math.min(bins, to); k++) { lo = Math.min(lo, values[2 * k]); hi = Math.max(hi, values[2 * k + 1]); }
    top.push(`${i},${(-hi).toFixed(3)}`); low.unshift(`${i},${(-lo).toFixed(3)}`);
  }
  return [...top, ...low].join(' ');
}

/** The outline with the part chosen, whose nearer end follows a press. */
function PartOf({ shown, part, onChange }: { shown: Shown; part: readonly [number, number]; onChange(p: [number, number]): void }) {
  const area = useRef<HTMLDivElement>(null), end = useRef<0 | 1 | null>(null), { secs } = shown, share = (s: number) => `${(s / secs) * 100}%`;
  const move = (which: 0 | 1, to: number) => { const t = clamp(to, 0, secs); onChange(which ? [part[0], Math.max(t, Math.min(secs, part[0] + SHORTEST))] : [Math.min(t, Math.max(0, part[1] - SHORTEST)), part[1]]); };
  const at = (e: React.PointerEvent) => { const r = area.current!.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1) * secs; };
  const drop = () => { end.current = null; };
  return (
    <div ref={area} className="wt-area wt-part" onPointerDown={e => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      const t = at(e), which = Math.abs(t - part[0]) <= Math.abs(t - part[1]) ? 0 : 1;
      end.current = which;
      move(which, t);
    }} onPointerMove={e => { if (end.current !== null) move(end.current, at(e)); }} onPointerUp={drop} onPointerCancel={drop}>
      <svg viewBox={`0 -1.02 ${COLUMNS} 2.04`} preserveAspectRatio="none" aria-hidden="true"><polygon className="wt-tone" points={shown.outline} /></svg>
      <i className="wt-out" style={{ left: 0, width: share(part[0]) }} /><i className="wt-out" style={{ right: 0, width: share(secs - part[1]) }} />
      {([0, 1] as const).map(k => (
        <span key={k} className="wt-end" style={{ left: share(part[k]) }} role="slider" tabIndex={0} aria-label={k ? 'End' : 'Start'} aria-valuemin={0} aria-valuemax={secs} aria-valuenow={part[k]} aria-valuetext={`${part[k].toFixed(2)} seconds`}
          onKeyDown={e => { const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (by) { e.preventDefault(); move(k, part[k] + (by * secs) / 100); } }} />
      ))}
    </div>
  );
}

/** What was found, in words. */
function saysOf(f: FoundFrames): string {
  const name = (n: number) => noteName(Math.round(n) - 60), low = Math.min(...f.notes), high = Math.max(...f.notes);
  return `${f.frames.length} ${f.frames.length === 1 ? 'frame' : 'frames'}, from ${name(low) === name(high) ? `the note ${name(low)}` : `notes between ${name(low)} and ${name(high)}`}.${f.clear < 0.6 ? ' Much of this part has no clear note, and was left out.' : ''}`;
}

/** The dialog. onMade: takes the frames; first: the sample to begin with. */
export function WaveFromSound({ first = '', onMade, onClose }: { first?: string; onMade(frames: readonly Frame[], sample: string): void; onClose(): void }) {
  const { a } = usePanel(), { ctx } = a.engine;
  const [sample, setSample] = useState(first), [shown, setShown] = useState<Shown | null>(null), [part, setPart] = useState<readonly [number, number]>([0, 0]), [count, setCount] = useState(MAX_FRAMES);
  /** The last answer, and what it is the answer to. */
  const [answer, setAnswer] = useState<{ to: string; found: FoundFrames | null } | null>(null);
  const [from, to] = part, asked = shown?.id === sample && sample ? `${sample} ${from} ${to} ${count}` : '', found = answer?.to === asked ? answer.found : undefined;
  useEffect(() => {
    if (!sample) return;
    let gone = false;
    void zoneSounds.sample(ctx, sample).then(p => {
      if (gone || !p) return;
      setShown({ id: sample, secs: p.buffer.duration, outline: outlineOf(p.buffer) });
      setPart([0, p.buffer.duration]);
    });
    return () => { gone = true; };
  }, [ctx, sample]);
  useEffect(() => {
    if (!asked) return;
    let gone = false;
    // Not at every step of a drag
    const t = setTimeout(() => {
      const done = (f: FoundFrames | null) => { if (!gone) setAnswer({ to: asked, found: f }); };
      loadedTables.frames(ctx, sample, from, to, count).then(done, () => done(null));
    }, 150);
    return () => { gone = true; clearTimeout(t); };
  }, [ctx, asked, sample, from, to, count]);
  return (
    <SmallDialog id="wt-sound" title="Wavetable from a recording" className="wt-sound" onCancel={onClose}
      buttons={<><button onClick={onClose}>Cancel</button><button className="primary" disabled={!found} onClick={() => { if (found) onMade(found.frames, sample); }}>Make the wavetable</button></>}>
      <p>Takes single waves out of a sound with one clear note at a time: a sung vowel, a word, a string or a horn. Moving Position then goes through how it changed.</p>
      <div className="wt-pick"><SamplePicker value={sample} empty="Choose a sample" onChoose={setSample} /></div>
      {shown?.id === sample && <>
        <PartOf shown={shown} part={part} onChange={setPart} />
        <p className="empty">From {from.toFixed(2)} s to {to.toFixed(2)} s. Drag the ends to the part you want.</p>
        <label className="tl-transpose">Frames
          <select value={count} onChange={e => setCount(Number(e.target.value))}>{[1, 2, 4, 8, 12, 16].map(n => <option key={n}>{n}</option>)}</select>
        </label>
        <div className="wt-frames wt-look" aria-hidden="true">{found?.frames.map((f, i) => (
          <span key={i} className="wt-frame"><svg viewBox="0 -1.1 1 2.2" preserveAspectRatio="none"><polyline points={shapeOf(f).map(([x, v]) => `${x},${-v}`).join(' ')} /></svg></span>
        ))}</div>
        <p role="status">{found === undefined ? 'Listening…' : found ? saysOf(found) : 'No clear note was found here. Noise, drums and chords have none: try another part, or another sample.'}</p>
      </>}
    </SmallDialog>
  );
}
