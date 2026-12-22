// A fader of the mixer, for a track or the master: the slider with a scale in dB beside it, its volume in words below, a level meter, and
// above them the loudest peak there has been, which a click clears.
import { useRef } from 'react';
import { dbText, faderMarks } from '../core/levels';
import { LevelMeter } from './levelMeter';

/** A volume in words, as the fader shows it: in percent and in dB. */
export const volumeText = (v: number) => `${Math.round(v * 100)}% · ${dbText(v)} dB`;

/**
 * The fader. name: whose it is, for tooltips; read: the peaks of its two channels now, or null while the meter rests; volume, max: the gain it is
 * set to, and its largest. children: the slider; out: the text of the volume, for the slider to write volumeText into while a line or a recording moves it.
 */
export function Fader({ name, read, volume, max, out, children }: {
  name: string; read: (() => readonly [number, number]) | null; volume: number; max: number;
  out: React.RefObject<HTMLOutputElement>; children: React.ReactNode;
}) {
  const peak = useRef<HTMLButtonElement>(null), loudest = useRef(0);
  // Written here, not through React, as a loud passage changes it many times a second
  const show = (v: number) => {
    loudest.current = v;
    if (!peak.current) return;
    peak.current.textContent = dbText(v);
    peak.current.classList.toggle('over', v > 1);
  };
  return (
    <div className="fader">
      <button ref={peak} className="fader-peak" aria-label={`Loudest peak of ${name}, in dB. Press to start again.`}
        title={`The loudest ${name} has been, in dB below full scale. Red is over full scale, where sound can distort. Click to start again.`} onClick={() => show(0)}>−∞</button>
      <div className="fader-body">
        {read && <LevelMeter read={read} label={`How loud ${name} is, left and right`} onPeak={v => { if (v > loudest.current) show(v); }} />}
        {children}
        <span className="fader-scale" aria-hidden="true">
          {faderMarks(max).map(m => <i key={m.gain} style={{ '--at': m.at } as React.CSSProperties}>{dbText(m.gain, 0)}</i>)}
        </span>
      </div>
      <output ref={out}>{volumeText(volume)}</output>
    </div>
  );
}
