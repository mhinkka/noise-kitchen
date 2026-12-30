// Panel building blocks shared by every module: knobs, jacks, switches, lights, layout and animation.
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { clamp, fromNorm, parseValue, toNorm } from '../core/params';
import { semitonesTo } from '../core/pitchOf';
import { pitchName } from '../core/scales';
import { canAutomate, lineOf } from '../core/automation';
import { knobPlace } from '../core/trackLines';
import type { MidiMap, ParamDef, PortKind } from '../core/types';
import { useControllerDevice, useMidiTrouble } from './midi';
import { usePanel } from './context';
import { useKnobMark, type KnobMark } from './controller/knobMarks';
import { LONG_PRESS, LONG_PRESS_SLOP } from './gestures';
import { useLatest, useRaf } from './hooks';
import { ModuleMenu } from './moduleMenu';
import { colors } from './themes';
import { feedAt } from './songFeed';
import { useTurned, type Turned } from './turnedKnobs';

const KIND: Record<PortKind, string> = { audio: 'audio', cv: 'CV', gate: 'gate' };
const SIZES = { lg: 58, md: 42, sm: 32 };
type Size = keyof typeof SIZES;

/**
 * Prepares a canvas for drawing at the screen's pixel density and returns its 2D context with
 * the size in CSS pixels, or null if the canvas is not mounted yet.
 */
export function prepareCanvas(c: HTMLCanvasElement | null) {
  if (!c) return null;
  const dpr = devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight, PW = Math.round(W * dpr);
  if (c.width !== PW) { c.width = PW; c.height = Math.round(H * dpr); }
  const g = c.getContext('2d')!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { g, W, H };
}

/** Clears a screen canvas (see the .scope class) and draws its graticule of cols by rows divisions. */
export function drawGrid(g: CanvasRenderingContext2D, W: number, H: number, cols: number, rows: number) {
  g.fillStyle = colors().screen;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = colors().screenGrid;
  g.lineWidth = 1;
  for (let i = 1; i < cols; i++) { g.beginPath(); g.moveTo((i * W) / cols, 0); g.lineTo((i * W) / cols, H); g.stroke(); }
  for (let i = 1; i < rows; i++) { g.beginPath(); g.moveTo(0, (i * H) / rows); g.lineTo(W, (i * H) / rows); g.stroke(); }
}

/** What a control shows beside its own value while it follows a line: where the line holds it now, or undefined for its own value. */
type Heard = () => number | undefined;

/**
 * Keeps a control's picture at the value heard, while it follows a line along the song. It writes to the page itself, at the redraw rate of
 * the settings: through React's state, the panel would be drawn anew at every frame.
 */
function Follow({ heard, value, show }: { heard: Heard; value: number; show(v: number): void }) {
  const last = useRef<number>();
  // Drawing the control has put its own value back
  useLayoutEffect(() => { last.current = undefined; });
  useRaf(() => {
    const v = heard() ?? value;
    if (v !== last.current) show(last.current = v);
  });
  return null;
}

/** How long a finger must rest on a knob to open its value box, in milliseconds. */
const KNOB_HOLD = 500;

/**
 * A rotary knob for one parameter: drag, wheel, arrow keys, double-click to reset. Right-click, Enter,
 * or holding a finger still on it calls onEdit, to type a value. midi: the hardware control mapped to it;
 * learning: it is waiting for one. locked: it only shows a value, and turning it does nothing. heard: where something else than its own
 * value may hold it now, and it turns with that; lined: it follows a line along the song. was: its value in the original instrument, where that differs, which a tick marks. onGrab: a hand takes hold of it, or lets it go.
 */
export function Knob({ pd, value, size, color, tip, tipTitle, onBegin, onChange, onGrab, onEdit, midi, learning, locked, heard, lined, was, turned: byMidi, mark }: {
  pd: ParamDef; value: number; was?: number; size: Size; color: string; tip?: string; tipTitle?: string;
  onBegin(): void; onChange(v: number): void; onGrab?(held: boolean): void; onEdit?(at: DOMRect): void; midi?: MidiMap; learning?: boolean; locked?: boolean; heard?: Heard; lined?: boolean;
  /** A MIDI controller is turning it: see turnedKnobs.ts. */
  turned?: Turned;
  /** The knob of a connected controller that moves it by itself, without MIDI learn. */
  mark?: KnobMark;
}) {
  const [active, setActive] = useState(false);
  const st = useRef<{ y: number; n: number; x0: number; y0: number; hold: number } | null>(null);
  const el = useRef<HTMLDivElement>(null);
  const cap = useRef<SVGGElement>(null), says = useRef<HTMLSpanElement>(null);
  /** The value it shows now, which turning it goes on from. */
  const now = () => heard?.() ?? value;
  const latestRef = useLatest({ now, onChange, onBegin });
  const text = (v: number) => (pd.fmt ? pd.fmt(v) : v.toFixed(2));
  const travel = (v: number) => clamp(toNorm(pd, v), 0, 1);
  const turned = (v: number) => `rotate(${-135 + travel(v) * 270})`;
  const px = SIZES[size];

  useEffect(() => {
    const node = el.current!;
    let last = 0;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const L = latestRef.current;
      if (performance.now() - last > 600) L.onBegin();
      last = performance.now();
      const step = pd.step ? pd.step / (pd.max - pd.min) : e.shiftKey ? 0.004 : 0.025;
      L.onChange(fromNorm(pd, toNorm(pd, L.now()) - Math.sign(e.deltaY) * step));
    };
    node.addEventListener('wheel', wheel, { passive: false });
    return () => node.removeEventListener('wheel', wheel);
  }, [pd, latestRef]);

  const nudge = (d: number) => {
    const n = travel(now());
    onBegin();
    const step = pd.step ? pd.step / (pd.max - pd.min) : d;
    onChange(fromNorm(pd, n + Math.sign(d) * Math.max(Math.abs(d), step)));
  };
  const release = () => {
    if (!st.current) return;
    window.clearTimeout(st.current.hold);
    st.current = null;
    setActive(false);
    onGrab?.(false);
  };
  const edit = () => { release(); if (el.current) onEdit?.(el.current.getBoundingClientRect()); };

  return (
    <div
      ref={el}
      className={'knob' + (active ? ' on' : '') + (midi || mark ? ' mapped' : '') + (learning ? ' learning' : '') + (locked ? ' locked' : '')}
      data-turned={byMidi}
      aria-disabled={locked}
      tabIndex={0}
      role="slider"
      aria-label={pd.label}
      aria-valuenow={value}
      aria-valuemin={pd.min}
      aria-valuemax={pd.max}
      aria-valuetext={pd.fmt?.(value)}
      aria-description={tip}
      data-tip={tip && [tip, ...(midi ? [`Played by MIDI CC ${midi.cc} on channel ${midi.ch}.`] : mark ? [`Moved by knob ${mark.knob} of the ${mark.device}.`] : []), ...(was !== undefined ? [`The orange mark shows where it was: ${text(was)}.`] : []), ...(lined ? [FOLLOWS] : [])].join(' ')}
      data-tip-title={tipTitle ?? pd.label}
      onContextMenu={e => { e.preventDefault(); edit(); }}
      onPointerDown={e => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.focus();
        // Touch and pen have no right button: holding the knob still opens the value box instead
        const hold = e.pointerType === 'mouse' ? 0 : window.setTimeout(edit, KNOB_HOLD);
        st.current = { y: e.clientY, n: travel(now()), x0: e.clientX, y0: e.clientY, hold };
        onBegin();
        onGrab?.(true);
        setActive(true);
      }}
      onPointerMove={e => {
        const s = st.current;
        if (!s) return;
        if (s.hold && Math.hypot(e.clientX - s.x0, e.clientY - s.y0) > 6) { window.clearTimeout(s.hold); s.hold = 0; }
        s.n = clamp(s.n + (s.y - e.clientY) * (e.shiftKey ? 0.0008 : 0.006), 0, 1);
        s.y = e.clientY;
        const v = fromNorm(pd, s.n);
        if (v !== now()) onChange(v);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onDoubleClick={() => { onBegin(); onChange(pd.def); }}
      onKeyDown={e => {
        const d = e.shiftKey ? 0.004 : 0.03;
        if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); nudge(d); }
        if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); nudge(-d); }
        if (e.key === 'Enter') { e.preventDefault(); edit(); }
      }}
    >
      {midi ? <span className="kmidi" aria-hidden="true">{midi.cc}</span> : mark && <span className="kmidi own" aria-hidden="true">{mark.knob}</span>}
      {lined && <LineMark />}
      {heard && <Follow heard={heard} value={value} show={v => { cap.current?.setAttribute('transform', turned(v)); if (says.current) says.current.textContent = text(v); }} />}
      <span className="kval" ref={says}>{text(value)}</span>
      <svg viewBox="-60 -60 120 120" width={px} height={px} aria-hidden="true">
        {Array.from({ length: 11 }, (_, i) => (
          <line key={i} y1={-51} y2={-58} stroke="var(--knob-tick)" strokeWidth={i % 5 ? 2 : 4} transform={`rotate(${-135 + i * 27})`} />
        ))}
        {was !== undefined && <line className="kwas" y1={-47} y2={-59} transform={turned(was)} />}
        <circle r={47} fill="url(#kSkirt)" />
        <circle r={47} fill="none" stroke="#000" strokeOpacity=".5" />
        <circle r={36} fill="url(#kCap)" />
        <g ref={cap} transform={turned(value)}>
          <rect x={-4} y={-46} width={8} height={24} rx={3} fill={color} />
        </g>
        <circle r={36} fill="url(#kShine)" />
      </svg>
      <label>{pd.label}</label>
    </div>
  );
}

/** What the tooltip adds for a control with a line. */
const FOLLOWS = 'It follows a line along the song: right-click it, or hold a finger on it, to see the line.';

/** The mark on a control that follows a line. */
const LineMark = () => (
  <svg className="kline" viewBox="0 0 12 10" width="12" height="10" aria-hidden="true"><path d="M1.5 8.5 5 3l3 3 2.5-4.5" /></svg>
);

/**
 * What a control needs of the line that parameter p of the module being rendered may follow: whether it can have one, whether it has, and a
 * reader of the value heard, if a line or a recording may hold it. turned: how a MIDI controller is turning it now, if it is; mark: which knob of a known controller moves it.
 */
function useLine(pd: ParamDef) {
  const { mod, a } = usePanel();
  const { knobs, automation } = a.engine, recording = useSyncExternalStore(knobs.subscribe, knobs.isLive);
  // A SCENES module with a line moves the knobs it stores, which have none of their own
  const others = useSyncExternalStore(automation.subscribe, automation.movesOthers);
  const can = canAutomate(pd), lined = can && !!lineOf(mod, pd.id), at = knobPlace(mod, pd.id), id = a.engineId(at.module);
  const turned = useTurned(id, at.param), mark = useKnobMark(id, at.param);
  if (!can || !(lined || recording || others)) return { can, lined, turned, mark };
  return { can, lined, turned, mark, heard: () => automation.heard(id, at.param) };
}

/** How far apart two values of a knob may be and still count as the same, in knob travel (0–1). */
const SAME = 1e-3;

/** The definition, current value and tooltip of a parameter of the module being rendered. */
function useParam(p: string) {
  const { mod, spec, a, was } = usePanel();
  const pd = spec.def.params.find(x => x.id === p);
  if (!pd) throw new Error(`${spec.def.name} has no parameter "${p}"`);
  const value = mod.params[p] ?? pd.def, first = was ? was.params[p] ?? pd.def : value;
  return {
    pd, value, /** Its value in the original instrument, if that is another. */ was: Math.abs(toNorm(pd, first) - toNorm(pd, value)) > SAME ? first : undefined, tip: spec.doc.params[p], title: `${spec.def.name} ${pd.label}`,
    /** Sets it by hand, in one movement. */
    set: (v: number) => { a.touchKnob(); a.turnKnob(mod.id, p, v); },
  };
}

/** What a knob shows while something else sets its value: that value, and who sets it, for the tooltip. */
export interface KnobLock { value: number; tip: string }

const nothing = () => { /* a locked knob does nothing */ };

/**
 * Knob bound to parameter p of the module being rendered, with its value box and MIDI mapping. lock: shows
 * another value in place of the parameter's, which is kept for when the lock is gone.
 */
export function K({ p, size = 'md', lock }: { p: string; size?: Size; lock?: KnobLock }) {
  const { mod, spec, a, learn } = usePanel();
  const { pd, value, was, tip, title, set } = useParam(p);
  const [editAt, setEditAt] = useState<DOMRect | null>(null);
  const midi = mod.midi?.[p], { can, lined, heard, turned, mark } = useLine(pd);
  if (lock) {
    return <Knob pd={pd} value={lock.value} size={size} color={spec.def.color} tip={lock.tip} tipTitle={title} onBegin={nothing} onChange={nothing} locked />;
  }
  return <>
    <Knob pd={pd} value={value} size={size} color={spec.def.color} midi={midi} learning={learn === p} heard={heard} lined={lined} was={was} turned={turned} mark={mark}
      tip={tip} tipTitle={title} onBegin={a.touchKnob} onChange={v => a.turnKnob(mod.id, p, v)} onGrab={held => a.grabKnob(mod.id, p, held)} onEdit={setEditAt} />
    {editAt && <KnobEditor at={editAt} pd={pd} value={heard?.() ?? value} was={was} title={title} midi={midi} knob={mod.ctl?.[p] ?? 0} onKnob={n => a.controllerKnob(mod.id, p, n)} onClose={() => setEditAt(null)}
      onSet={set}
      onLearn={() => a.midiLearn(mod.id, p)} onUnmap={() => a.midiUnmap(mod.id, p)}
      line={can ? lined : undefined} onAutomate={() => a.automate(mod.id, p)} onRemoveLine={() => a.removeLine(mod.id, p)} />}
  </>;
}

/**
 * The box for typing a knob's value, opened under the knob at screen rectangle `at`. It also resets the
 * knob, maps it to a MIDI controller and gives it a line to follow along the song. Enter applies, Esc or a press outside closes it.
 */
export function KnobEditor({ at, pd, value, was, title, midi, knob, pitch, onKnob, onSet, onLearn, onUnmap, line, onAutomate, onRemoveLine, onClose }: {
  /** For a knob in semitones, the note heard at 0, as MIDI counts and with decimals: a note can then be typed too. */
  pitch?: number;
  at: DOMRect; pd: ParamDef; value: number; title: string; midi?: MidiMap;
  /** Its value in the original instrument, if that is another. */
  was?: number;
  /** The knob of a known controller the user gave it, from 1, or 0 for none. */
  knob?: number; onKnob?(n: number): void;
  onSet(v: number): void;
  /** Left out for a knob that is no parameter of a module: it cannot be mapped. */
  onLearn?(): void; onUnmap?(): void; onClose(): void;
  /** Whether the knob follows a line; undefined for one that cannot. */
  line?: boolean; onAutomate?(): void; onRemoveLine?(): void;
}) {
  const fmt = pd.fmt ?? ((v: number) => v.toFixed(2));
  const [text, setText] = useState(() => fmt(value));
  const [bad, setBad] = useState(false);
  const controller = useControllerDevice(d => d.knobs > 0);
  const box = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [pos, setPos] = useState({ left: at.left, top: at.bottom + 6 });
  const close = useLatest(onClose);

  // Keep the box on screen: below the knob, or above it near the bottom edge
  useLayoutEffect(() => {
    const r = box.current!.getBoundingClientRect(), m = 8;
    const left = clamp(at.left + at.width / 2 - r.width / 2, m, innerWidth - r.width - m);
    const top = at.bottom + 6 + r.height > innerHeight - m ? Math.max(m, at.top - 6 - r.height) : at.bottom + 6;
    setPos({ left, top });
  }, [at]);

  useEffect(() => {
    input.current?.select();
    const down = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close.current(); };
    const t = requestAnimationFrame(() => addEventListener('pointerdown', down, true));
    return () => { cancelAnimationFrame(t); removeEventListener('pointerdown', down, true); };
  }, [close]);

  const range = pitch === undefined ? `${fmt(pd.min)} to ${fmt(pd.max)}` : `${fmt(pd.min)} to ${fmt(pd.max)}, or a note from ${pitchName(Math.ceil(pitch + pd.min))} to ${pitchName(Math.floor(pitch + pd.max))}`;
  const trouble = useMidiTrouble();
  const apply = () => {
    // Left as it was, it keeps what its text rounds off
    if (text === fmt(value)) { onClose(); return; }
    const v = (pitch === undefined ? undefined : semitonesTo(pitch, text)) ?? parseValue(pd, text, value);
    if (v === null || (pitch !== undefined && (v < pd.min || v > pd.max))) { setBad(true); input.current?.select(); return; }
    onSet(clamp(v, pd.min, pd.max));
    onClose();
  };

  return createPortal(
    <form className="kedit" data-own-esc="" ref={box} style={pos} aria-label={`${title} value`}
      onSubmit={e => { e.preventDefault(); apply(); }}
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      <div className="kedit-title">{title}</div>
      <div className="kedit-row">
        <input ref={input} value={text} spellCheck={false} autoComplete="off" aria-invalid={bad}
          onChange={e => { setText(e.target.value); setBad(false); }} />
        <button type="submit" className="kedit-ok" aria-label="Set value">Set</button>
      </div>
      <div className={'kedit-hint' + (bad ? ' bad' : '')}>
        {bad ? `Type a value from ${range}.` : `${range} · default ${fmt(pd.def)}`}
      </div>
      <div className="kedit-row">
        <button type="button" onClick={() => { onSet(pd.def); onClose(); }}>Default</button>
        {was !== undefined && <button type="button" onClick={() => { onSet(was); onClose(); }} title={`Back to ${fmt(was)}, as in the original instrument`}>Original</button>}
        {!onLearn ? null : midi
          ? <button type="button" onClick={() => { onUnmap?.(); onClose(); }} title={`Played by CC ${midi.cc}, channel ${midi.ch}`}>Forget MIDI CC {midi.cc}</button>
          : <button type="button" disabled={!!trouble} title={trouble ?? 'Then move a knob or slider on your MIDI controller'}
            onClick={() => { onLearn(); onClose(); }}>MIDI learn</button>}
      </div>
      {line !== undefined && (
        <div className="kedit-row">
          <button type="button" onClick={() => { onAutomate?.(); onClose(); }}
            title={line ? 'Shows the line it follows along the song, in the track view' : 'Draw a line along the song, in the track view, that turns this knob while the song plays'}>{line ? 'Show the line' : 'Automate'}</button>
          {line && <button type="button" onClick={() => { onRemoveLine?.(); onClose(); }} title="The knob then stays at its own value">Remove the line</button>}
        </div>
      )}
      {controller && onKnob && (
        <div className="kedit-row">
          <label>{controller.name}
            <select value={knob} onChange={e => { onKnob(+e.target.value); onClose(); }}>
              <option value={0}>Automatic</option>
              {Array.from({ length: controller.knobs }, (_, i) => <option key={i} value={i + 1}>Knob {i + 1}</option>)}
            </select>
          </label>
        </div>
      )}
    </form>,
    document.body,
  );
}

/**
 * On/off button bound to 0/1 parameter p. labels: text when off and when on (default: the parameter label). A right-click, or holding a
 * finger on it, offers a line to follow along the song. trouble: why it cannot be switched on, if it cannot.
 */
export function T({ p, labels, className = 'tg', onToggle, trouble }: {
  p: string; trouble?: string | null; labels?: [string, string]; className?: string; onToggle?(on: boolean): void;
}) {
  const { mod, a } = usePanel();
  const { pd, value, tip, title, set } = useParam(p), { can, lined, heard, turned } = useLine(pd);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const el = useRef<HTMLButtonElement>(null), says = useRef<HTMLSpanElement>(null);
  /** A finger resting on it: the timer, where it is, and whether it has opened the menu, so that lifting it does not switch. */
  const hold = useRef({ timer: 0, x: 0, y: 0, opened: false });
  const letGo = () => window.clearTimeout(hold.current.timer);
  useEffect(() => letGo, []);
  const on = value >= 0.5, text = (o: boolean) => (labels ? labels[o ? 1 : 0] : pd.label);
  const show = (v: number) => {
    const o = v >= 0.5;
    el.current?.classList.toggle('on', o);
    el.current?.setAttribute('aria-pressed', String(o));
    if (says.current) says.current.textContent = text(o);
  };
  const click = () => {
    if (hold.current.opened) { hold.current.opened = false; return; }
    const to = (heard?.() ?? value) < 0.5;
    set(to ? 1 : 0);
    onToggle?.(to);
  };
  return <>
    <button ref={el} className={className + (on ? ' on' : '')} data-turned={turned} aria-pressed={on} aria-label={pd.label} disabled={!!trouble && !on} data-tip={trouble ?? (tip && (lined ? `${tip} ${FOLLOWS}` : tip))} data-tip-title={title} onClick={click}
      onContextMenu={can ? e => { e.preventDefault(); letGo(); setMenu({ x: e.clientX, y: e.clientY }); } : undefined}
      onPointerDown={can ? e => {
        letGo();
        const { clientX: x, clientY: y } = e;
        const open = () => { hold.current.opened = true; setMenu({ x, y }); };
        hold.current = { timer: e.pointerType === 'mouse' ? 0 : window.setTimeout(open, LONG_PRESS), x, y, opened: false };
      } : undefined}
      onPointerMove={e => { if (Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > LONG_PRESS_SLOP) letGo(); }} onPointerUp={letGo} onPointerCancel={letGo}>
      <span className="swled" /><span ref={says}>{text(on)}</span>
      {lined && <LineMark />}
      {heard && <Follow heard={heard} value={value} show={show} />}
    </button>
    {menu && <ModuleMenu x={menu.x} y={menu.y} title={title} onClose={() => { hold.current.opened = false; setMenu(null); }} onPick={act => (act === 'remove' ? a.removeLine : a.automate)(mod.id, p)}
      items={[{ act: 'automate', label: heard ? 'Show the line' : 'Automate' }, ...(heard ? [{ act: 'remove', label: 'Remove the line' }] : [])]} />}
  </>;
}

/** The pins around the middle of a jack or a plug that carries several channels. */
export const JackPins = ({ r }: { r: number }) => <>{[0, 1, 2, 3, 4, 5].map(i => <circle key={i} className="pin" cx={r * Math.sin(i * Math.PI / 3)} cy={-r * Math.cos(i * Math.PI / 3)} r={1.4} />)}</>;

/** The picture of a jack. Its hole is lit by --sig. wide: it carries several channels, so it is round, with a wide hole and pins, as the thick cables have. */
export const JackFace = ({ wide }: { wide?: boolean }) => wide ? (
  <svg viewBox="-14 -14 28 28" width="28" height="28" aria-hidden="true">
    <circle r={13} fill="url(#jNut)" stroke="var(--jack-edge)" strokeWidth=".6" />
    <circle r={10.5} fill="var(--jack-hole)" stroke="var(--jack-ring)" strokeWidth="1.2" />
    <JackPins r={7.4} />
    <circle r={4.2} className="sig" />
  </svg>
) : (
  <svg viewBox="-14 -14 28 28" width="28" height="28" aria-hidden="true">
    <polygon points="0,-13 11.3,-6.5 11.3,6.5 0,13 -11.3,6.5 -11.3,-6.5" fill="url(#jNut)" stroke="var(--jack-edge)" strokeWidth=".6" />
    <circle r={7.5} fill="var(--jack-hole)" stroke="var(--jack-ring)" strokeWidth="1.2" />
    <circle r={4.2} className="sig" />
  </svg>
);

/** Patch jack for port p; out marks an output. Outputs sit on the dark plate, as on Eurorack panels. */
export function J({ p, out }: { p: string; out?: boolean }) {
  const { mod, spec: { def, doc }, a, dragDir, ports, feeds, wide } = usePanel();
  const pd = (out ? def.outputs : def.inputs).find(x => x.id === p);
  // Inside a sub-patch, the jacks that are the sub-patch's own get a ring and say so
  const own = ports?.[`${p}:${out ? 'o' : 'i'}`];
  if (!pd) throw new Error(`${def.name} has no ${out ? 'output' : 'input'} "${p}"`);
  const dir = out ? 'o' : 'i', fed = out ? undefined : feedAt(feeds, p);
  const side = out ? 'output' : 'input';
  const hot = dragDir !== null && dragDir !== dir, many = !!wide?.includes(` ${p}:${dir} `);
  return (
    <div className={'jack' + (hot ? ' hot' : '') + (own !== undefined ? ' own' : '') + (fed ? ' fed' : '')}>
      <span>{pd.label}</span>
      <div
        ref={el => a.reg(`${mod.id}:${p}:${dir}`, el)}
        className="jk"
        data-jack=""
        data-m={mod.id}
        data-p={p}
        data-dir={dir}
        aria-label={`${def.name} ${pd.label} ${side}`}
        data-tip={(own !== undefined ? `This is the sub-patch's ${side} “${own}”: cables plugged into “${own}” outside ${out ? 'carry' : 'arrive at'} this jack. ` : '') + (fed ? `${fed} No cable is needed for this. ` : '') + ((out ? doc.outputs : doc.inputs)[p] ?? '')}
        data-tip-title={`${def.name} ${pd.label} ${side} · ${KIND[pd.kind]}${many ? ', several channels' : ''}`}
        onPointerDown={e => a.jackDown(e, mod.id, p, !!out)}
        onContextMenu={e => { e.preventDefault(); a.jackMenu(e.clientX, e.clientY, mod.id, p, !!out); }}
      >
        <JackFace wide={many} />
      </div>
    </div>
  );
}

/** A light whose brightness follows get() (0–1), refreshed every frame. */
export function Led({ get, color }: { get(): number; color: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useRaf(() => { if (ref.current) ref.current.style.opacity = String(0.12 + 0.88 * clamp(get(), 0, 1)); });
  return <span className="led" ref={ref} style={{ background: color, boxShadow: `0 0 8px ${color}` }} />;
}

/** A light with a caption. row lays them side by side. */
export function LabeledLed({ label, get, row }: { label: string; get(): number; row?: boolean }) {
  return <div className={'ledbox' + (row ? ' row' : '')}><Led color="var(--warn)" get={get} /><label>{label}</label></div>;
}

type Kids = { children: React.ReactNode; cols?: number };
const grid = (className: string) => ({ children, cols = 2 }: Kids) =>
  <div className={className} style={{ '--c': cols } as React.CSSProperties}>{children}</div>;

/** Grid of knobs, `cols` wide. */
export const Knobs = grid('knobs');
/** Grid of input jacks, `cols` wide. */
export const Ins = grid('ports');
/** Grid of output jacks on a dark plate, `cols` wide. */
export const Outs = grid('ports outs');
/** Puts an Ins and an Outs side by side in one row, each as wide as its column count. */
export const PortRow = ({ children }: { children: React.ReactNode }) => <div className="portrow">{children}</div>;
/** Flexible space that pushes the jacks to the bottom of the panel. */
export const Grow = () => <div className="grow" />;

/** Shared SVG gradients for knobs and jacks. Render once per page. */
export function Defs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <radialGradient id="kSkirt" cx="40%" cy="30%" r="80%">
          <stop offset="0" stopColor="var(--knob-skirt)" />
          <stop offset="1" stopColor="var(--knob-skirt-low)" />
        </radialGradient>
        <radialGradient id="kCap" cx="45%" cy="35%" r="75%">
          <stop offset="0" stopColor="var(--knob-cap)" />
          <stop offset="1" stopColor="var(--knob-cap-low)" />
        </radialGradient>
        <linearGradient id="kShine" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--panel-bright)" stopOpacity=".22" />
          <stop offset=".5" stopColor="var(--panel-bright)" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="jNut" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--jack-nut)" />
          <stop offset=".5" stopColor="var(--jack-nut-mid)" />
          <stop offset="1" stopColor="var(--jack-nut-low)" />
        </linearGradient>
      </defs>
    </svg>
  );
}
