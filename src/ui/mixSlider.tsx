// A slider that changes the song's mix: a track's volume and pan, and the master volume. It can follow a line along the song, as a knob
// can (core/mixLines.ts): its menu, from a right-click or a long press, starts or removes the line, and while the song plays it moves with
// the line. Turned while the song plays it leaves the line, or, while knobs are recorded, writes it (see ui/useKnobTurns.ts for knobs).
import { useRef, useState, useSyncExternalStore } from 'react';
import type { Engine } from '../audio/Engine';
import type { Song } from '../core/song';
import type { ParamDef } from '../core/types';
import { LONG_PRESS, LONG_PRESS_SLOP } from './gestures';
import { useRaf } from './hooks';
import { ModuleMenu } from './moduleMenu';
import type { SongEdits } from './tracks/songEdits';

/** What a slider needs to follow a line: the engine's id of its knob and the knob, whether it has a line, and what its menu does. */
export interface SliderLine {
  engine: Engine;
  /** The engine's id of the knob's made-up module (see core/mixLines.ts). */
  id: string;
  pd: ParamDef;
  lined: boolean;
  onAutomate(): void;
  onRemove(): void;
  /** Tells the value heard while a line or a recording holds it, or the own value again; for text shown beside the slider. */
  onHeard?(v: number): void;
}

/**
 * The slider. short: the text beside it; label: its full name; onValue: the song with the new value. reset: what a
 * double-click sets it to, if anything. All the moves of one drag, or one visit with the keyboard, make one undo step.
 */
export function MixSlider({ label, short, title = label, value, min, max, text, reset, edits, onValue, line, upright, reached }: {
  label: string; short: string; title?: string; value: number; min: number; max: number; text?: string; reset?: number;
  edits: SongEdits; onValue(s: Song, v: number): Song; line?: SliderLine;
  /** Standing up, as a fader of a mixer, with the low end at the bottom. */
  upright?: boolean;
  /** How much of its value is in use now, from 0 to 1, read at every frame: the slider is lit so far on the way to its knob. */
  reached?(): number;
}) {
  const fresh = useRef(true), input = useRef<HTMLInputElement>(null), shown = useRef(value), lit = useRef(0);
  const hold = useRef<{ timer: number; x: number; y: number } | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const again = () => { fresh.current = true; };
  const knobs = line?.engine.knobs, recording = useSyncExternalStore(knobs?.subscribe ?? noSubscribe, knobs?.isLive ?? never);
  const heard = () => (line ? line.engine.automation.heard(line.id, line.pd.id) : undefined);

  // While a line or a recording may hold it, the slider shows what is heard: written here, not through React, as it changes many times a second
  useRaf(() => {
    if (!reached || !input.current) return;
    const now = Math.round(Math.min(1, reached()) * 50) / 50;
    if (now === lit.current) return;
    lit.current = now;
    input.current.style.setProperty('--reached', String(now));
  });
  useRaf(() => {
    if (!line || !input.current) return;
    const v = (line.lined || recording ? heard() : undefined) ?? value;
    if (v === shown.current) return;
    shown.current = v;
    input.current.value = String(v);
    line.onHeard?.(v);
  });

  const letGo = () => { if (hold.current) window.clearTimeout(hold.current.timer); hold.current = null; };
  const grab = (held: boolean) => line?.engine.knobs.grab(line.id, line.pd.id, held);
  const turn = (v: number) => {
    // Recorded, it is heard and written into the line, and the song keeps its own value
    if (line?.engine.knobs.turn(line.id, line.pd.id, line.pd, heard() ?? value, v)) return;
    if (line) line.engine.automation.take(line.id, line.pd.id);
    if (fresh.current) { edits.begin(`Changed the ${label.charAt(0).toLowerCase()}${label.slice(1)}`); fresh.current = false; }
    edits.set(s => onValue(s, v));
  };
  return (
    <label className={'trk-slide' + (upright ? ' upright' : '') + (line?.lined ? ' lined' : '') + (reached ? ' reaches' : '')} title={line?.lined ? `${title}. It follows a line along the song.` : title}><span>{short}</span>
      <input ref={input} type="range" aria-label={label} aria-valuetext={text} min={min} max={max} step={0.01} value={value} onFocus={again}
        style={reached && { '--at': (value - min) / (max - min) } as React.CSSProperties}
        onPointerDown={e => {
          again();
          grab(true);
          // A finger resting on it opens its menu, as a right-click does
          if (line && e.pointerType !== 'mouse') {
            const { clientX: x, clientY: y } = e;
            hold.current = { timer: window.setTimeout(() => { hold.current = null; grab(false); setMenu({ x, y }); }, LONG_PRESS), x, y };
          }
        }}
        onPointerMove={e => { if (hold.current && Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > LONG_PRESS_SLOP) letGo(); }}
        onPointerUp={() => { letGo(); grab(false); }} onPointerCancel={() => { letGo(); grab(false); }}
        onContextMenu={line ? e => { e.preventDefault(); letGo(); setMenu({ x: e.clientX, y: e.clientY }); } : undefined}
        onDoubleClick={reset === undefined ? undefined : () => { line?.engine.automation.take(line.id, line.pd.id); edits.change(s => onValue(s, reset), `Reset the ${label.charAt(0).toLowerCase()}${label.slice(1)}`); }}
        onChange={e => turn(+e.target.value)} />
      {menu && line && (
        <ModuleMenu x={menu.x} y={menu.y} title={label} onClose={() => setMenu(null)} onPick={act => (act === 'remove' ? line.onRemove : line.onAutomate)()}
          items={line.lined
            ? [{ act: 'show', label: 'Show the line' }, { act: 'remove', label: 'Remove the line' }]
            : [{ act: 'automate', label: 'Automate: follow a line along the song' }]} />
      )}
    </label>
  );
}

const noSubscribe = () => () => {};
const never = () => false;
