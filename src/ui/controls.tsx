// Panel building blocks shared by every module: knobs, jacks, switches, lights, layout and animation.
import { useEffect, useRef, useState } from 'react';
import { clamp, fromNorm, toNorm } from '../core/params';
import type { ParamDef, PortKind } from '../core/types';
import { usePanel } from './context';
import { useLatest, useRaf } from './hooks';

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
  g.fillStyle = '#0b1210';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#1f3a33';
  g.lineWidth = 1;
  for (let i = 1; i < cols; i++) { g.beginPath(); g.moveTo((i * W) / cols, 0); g.lineTo((i * W) / cols, H); g.stroke(); }
  for (let i = 1; i < rows; i++) { g.beginPath(); g.moveTo(0, (i * H) / rows); g.lineTo(W, (i * H) / rows); g.stroke(); }
}

/** A rotary knob for one parameter: drag, wheel, arrow keys, double-click to reset. */
export function Knob({ pd, value, size, color, tip, tipTitle, onBegin, onChange }: {
  pd: ParamDef; value: number; size: Size; color: string; tip?: string; tipTitle?: string;
  onBegin(): void; onChange(v: number): void;
}) {
  const [active, setActive] = useState(false);
  const st = useRef<{ y: number; n: number } | null>(null);
  const el = useRef<HTMLDivElement>(null);
  const latestRef = useLatest({ value, onChange, onBegin });
  const n = clamp(toNorm(pd, value), 0, 1);
  const ang = -135 + n * 270;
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
      L.onChange(fromNorm(pd, toNorm(pd, L.value) - Math.sign(e.deltaY) * step));
    };
    node.addEventListener('wheel', wheel, { passive: false });
    return () => node.removeEventListener('wheel', wheel);
  }, [pd, latestRef]);

  const nudge = (d: number) => {
    onBegin();
    const step = pd.step ? pd.step / (pd.max - pd.min) : d;
    onChange(fromNorm(pd, n + Math.sign(d) * Math.max(Math.abs(d), step)));
  };
  const release = () => { st.current = null; setActive(false); };

  return (
    <div
      ref={el}
      className={'knob' + (active ? ' on' : '')}
      tabIndex={0}
      role="slider"
      aria-label={pd.label}
      aria-valuenow={value}
      aria-valuemin={pd.min}
      aria-valuemax={pd.max}
      aria-valuetext={pd.fmt?.(value)}
      aria-description={tip}
      data-tip={tip}
      data-tip-title={tipTitle ?? pd.label}
      onPointerDown={e => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.focus();
        st.current = { y: e.clientY, n };
        onBegin();
        setActive(true);
      }}
      onPointerMove={e => {
        const s = st.current;
        if (!s) return;
        s.n = clamp(s.n + (s.y - e.clientY) * (e.shiftKey ? 0.0008 : 0.006), 0, 1);
        s.y = e.clientY;
        const v = fromNorm(pd, s.n);
        if (v !== value) onChange(v);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onDoubleClick={() => { onBegin(); onChange(pd.def); }}
      onKeyDown={e => {
        const d = e.shiftKey ? 0.004 : 0.03;
        if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); nudge(d); }
        if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); nudge(-d); }
      }}
    >
      <span className="kval">{pd.fmt ? pd.fmt(value) : value.toFixed(2)}</span>
      <svg viewBox="-60 -60 120 120" width={px} height={px} aria-hidden="true">
        {Array.from({ length: 11 }, (_, i) => (
          <line key={i} y1={-51} y2={-58} stroke="#3a3a3a" strokeWidth={i % 5 ? 2 : 4} transform={`rotate(${-135 + i * 27})`} />
        ))}
        <circle r={47} fill="url(#kSkirt)" />
        <circle r={47} fill="none" stroke="#000" strokeOpacity=".5" />
        <circle r={36} fill="url(#kCap)" />
        <g transform={`rotate(${ang})`}>
          <rect x={-4} y={-46} width={8} height={24} rx={3} fill={color} />
        </g>
        <circle r={36} fill="url(#kShine)" />
      </svg>
      <label>{pd.label}</label>
    </div>
  );
}

/** The definition, current value and tooltip of a parameter of the module being rendered. */
function useParam(p: string) {
  const { mod, spec, a } = usePanel();
  const pd = spec.def.params.find(x => x.id === p);
  if (!pd) throw new Error(`${spec.def.name} has no parameter "${p}"`);
  return {
    pd, value: mod.params[p] ?? pd.def, tip: spec.doc.params[p], title: `${spec.def.name} ${pd.label}`,
    set: (v: number) => { a.begin(); a.setParam(mod.id, p, v); },
  };
}

/** Knob bound to parameter p of the module being rendered. */
export function K({ p, size = 'md' }: { p: string; size?: Size }) {
  const { mod, spec, a } = usePanel();
  const { pd, value, tip, title } = useParam(p);
  return <Knob pd={pd} value={value} size={size} color={spec.def.color}
    tip={tip} tipTitle={title} onBegin={a.begin} onChange={v => a.setParam(mod.id, p, v)} />;
}

/** On/off button bound to 0/1 parameter p. labels: text when off and when on (default: the parameter label). */
export function T({ p, labels, className = 'tg', onToggle }: {
  p: string; labels?: [string, string]; className?: string; onToggle?(on: boolean): void;
}) {
  const { pd, value, tip, title, set } = useParam(p);
  const on = value >= 0.5;
  return (
    <button className={className + (on ? ' on' : '')} aria-pressed={on} aria-label={pd.label} data-tip={tip} data-tip-title={title}
      onClick={() => { set(on ? 0 : 1); onToggle?.(!on); }}>
      <span className="swled" />{labels ? labels[on ? 1 : 0] : pd.label}
    </button>
  );
}

/** Patch jack for port p; out marks an output. Outputs sit on the dark plate, as on Eurorack panels. */
export function J({ p, out }: { p: string; out?: boolean }) {
  const { mod, spec: { def, doc }, a, dragDir } = usePanel();
  const pd = (out ? def.outputs : def.inputs).find(x => x.id === p);
  if (!pd) throw new Error(`${def.name} has no ${out ? 'output' : 'input'} "${p}"`);
  const dir = out ? 'o' : 'i';
  const side = out ? 'output' : 'input';
  const hot = dragDir !== null && dragDir !== dir;
  return (
    <div className={'jack' + (hot ? ' hot' : '')}>
      <span>{pd.label}</span>
      <div
        ref={el => a.reg(`${mod.id}:${p}:${dir}`, el)}
        className="jk"
        data-jack=""
        data-m={mod.id}
        data-p={p}
        data-dir={dir}
        aria-label={`${def.name} ${pd.label} ${side}`}
        data-tip={(out ? doc.outputs : doc.inputs)[p]}
        data-tip-title={`${def.name} ${pd.label} ${side} · ${KIND[pd.kind]}`}
        onPointerDown={e => a.jackDown(e, mod.id, p, !!out)}
        onContextMenu={e => { e.preventDefault(); a.unplugJack(mod.id, p, !!out); }}
      >
        <svg viewBox="-14 -14 28 28" width="28" height="28" aria-hidden="true">
          <polygon points="0,-13 11.3,-6.5 11.3,6.5 0,13 -11.3,6.5 -11.3,-6.5" fill="url(#jNut)" stroke="#555" strokeWidth=".6" />
          <circle r={7.5} fill="#1a1a1a" stroke="#999" strokeWidth="1.2" />
          <circle r={4.2} className="sig" />
        </svg>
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
  return <div className={'ledbox' + (row ? ' row' : '')}><Led color="#ffb02e" get={get} /><label>{label}</label></div>;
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
          <stop offset="0" stopColor="#5a5a5e" />
          <stop offset="1" stopColor="#151517" />
        </radialGradient>
        <radialGradient id="kCap" cx="45%" cy="35%" r="75%">
          <stop offset="0" stopColor="#3b3b3f" />
          <stop offset="1" stopColor="#0d0d0e" />
        </radialGradient>
        <linearGradient id="kShine" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".22" />
          <stop offset=".5" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="jNut" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f4f4f4" />
          <stop offset=".5" stopColor="#a9a9ad" />
          <stop offset="1" stopColor="#6d6d72" />
        </linearGradient>
      </defs>
    </svg>
  );
}
