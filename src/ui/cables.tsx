// The cables over the rack: drawn as drooping curves between the jacks they plug into, with the cable
// being dragged. Clicks, double-clicks, right-clicks and long presses on a cable are reported to the rack.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { defOf } from '../core/subpatch';
import type { PolyLayout } from '../core/poly';
import type { Cable, End, ModuleState, Patch } from '../core/types';
import { CABLE_CLICK_WAIT, CLICK_SLOP, LONG_PRESS, LONG_PRESS_SLOP } from './gestures';
import { useLatest } from './hooks';
import { jackAt, jackKey as keyOf, type Pt } from './jackFinder';
import { useSettings } from './settings';
import { JackPins } from './controls';
import { rackScale } from './zoom';

/** A cable being dragged. fixed: the end that stays put. moved: the cable being re-plugged, if a plugged end was picked up. */
export interface Drag { fixed: End; fixedOut: boolean; color: string; pt: Pt; moved?: Cable }

/** A jack by its module's name and its own: “VCF In”. */
export function jackTitle(m: ModuleState, port: string, out = false) {
  const d = defOf(m);
  return `${d.name} ${(out ? d.outputs : d.inputs).find(x => x.id === port)?.label ?? port}`;
}

/** What a cable connects, for its menu's title: “VCO Saw → VCF In”. */
export function cableTitle(p: Patch, c: Cable) {
  const end = (e: End, out: boolean) => {
    const m = p.modules.find(x => x.id === e.m);
    return m ? jackTitle(m, e.p, out) : e.p;
  };
  return `${end(c.from, true)} → ${end(c.to, false)}`;
}

/** A cable's curve from a to b, drooping by droop (1 = normal, from the settings). */
function cablePath(a: Pt, b: Pt, droop = 1) {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  const sag = Math.min(30 + d * 0.28, 220) * droop;
  return `M${a.x} ${a.y} C${a.x} ${a.y + sag} ${b.x} ${b.y + sag} ${b.x} ${b.y}`;
}

/** The cables of the shown patch, and the one being dragged, drawn over the rack. */
export function Cables({ rack, jacks, cables, poly, drag, onDelete, onJackDown, onCableTap, onCableMenu, onCableCycle }: {
  rack: React.RefObject<HTMLDivElement>; jacks: Map<string, HTMLElement>; cables: Cable[];
  /** Channels per jack, so polyphonic cables can be drawn thicker. */
  poly: PolyLayout;
  drag: Drag | null; onDelete(id: string): void; onJackDown(e: React.PointerEvent, jack: HTMLElement): void;
  /** A touch or pen press on a cable away from its plugs. */
  onCableTap(e: React.PointerEvent, id: string): void;
  /** A right-click on a cable, or a finger held on it: open its menu at (x, y). */
  onCableMenu(x: number, y: number, id: string): void;
  /** A click with the mouse on a cable: give it the next colour. */
  onCableCycle(id: string): void;
}) {
  const { cableSag, cableOpacity, showCables } = useSettings();
  const [pts, setPts] = useState<Record<string, Pt>>({});
  const sig = useRef('');
  // Re-measures jack positions after every render and whenever the rack resizes
  const measure = () => {
    const r = rack.current?.getBoundingClientRect();
    if (!r) return;
    const z = rackScale(rack.current!); // jack points are in the rack's own, unzoomed pixels
    const next: Record<string, Pt> = {};
    for (const [k, el] of jacks) {
      if (!el.isConnected) continue;
      const b = el.getBoundingClientRect();
      next[k] = { x: Math.round((b.left + b.width / 2 - r.left) / z), y: Math.round((b.top + b.height / 2 - r.top) / z) };
    }
    const s = JSON.stringify(next);
    if (s !== sig.current) { sig.current = s; setPts(next); }
  };
  useLayoutEffect(measure);
  const measureRef = useLatest(measure);
  useEffect(() => {
    const run = () => measureRef.current();
    const ro = new ResizeObserver(run);
    if (rack.current) ro.observe(rack.current);
    document.fonts?.ready.then(run);
    return () => ro.disconnect();
  }, [measureRef, rack]);

  /** A plug; jack names the jack it sits in, so its centre can show that jack's signal. wide: that of a cable with several channels, which has pins. */
  const plug = (p: Pt, color: string, k: string, jack?: string, wide = false) => (
    <g key={k} className="plug" transform={`translate(${p.x} ${p.y})`} data-sig={jack}>
      <circle r={wide ? 11 : 9} fill={color} stroke="#0008" strokeWidth={1.5} />
      {wide && <JackPins r={7.4} />}
      <circle r={4} className="sig" />
    </g>
  );
  /** Whether what an output sends has several channels, and so whether the cable being dragged has. */
  const isWide = (from: End) => poly.outChannels(from.m, from.p) > 1, dragWide = !!drag && (drag.fixedOut ? isWide(drag.fixed) : !!drag.moved && isWide(drag.moved.from));
  const dragFixed = drag && pts[keyOf(drag.fixed, drag.fixedOut)];
  /** Opens a cable's menu when a finger rests on it, unless it lifts or moves first. */
  /** Where the mouse pressed a cable, for telling a click from a drag; null after a touch or a press on a plug. */
  const press = useRef<Pt | null>(null);
  /** A colour change waiting to see whether a click is the first of a double-click. */
  const pendingClick = useRef(0);
  /**
   * A click on a cable steps its colour, a moment later unless a second click (a double-click, which
   * removes it) follows. Touch taps are left out: a finger aimed at a control under a cable lands on
   * the cable too easily. Shift+click changes the colour at once (see onPointerDown).
   */
  const clicked = (e: React.MouseEvent, id: string) => {
    clearTimeout(pendingClick.current);
    const p = press.current;
    if (!p || e.detail !== 1 || e.shiftKey || Math.hypot(e.clientX - p.x, e.clientY - p.y) > CLICK_SLOP) return;
    pendingClick.current = window.setTimeout(() => onCableCycle(id), CABLE_CLICK_WAIT);
  };
  const hold = (e: React.PointerEvent, id: string) => {
    const { clientX: x, clientY: y } = e;
    const stop = () => { clearTimeout(t); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop); removeEventListener('pointermove', move); };
    const move = (m: PointerEvent) => { if (Math.hypot(m.clientX - x, m.clientY - y) > LONG_PRESS_SLOP) stop(); };
    const t = setTimeout(() => { stop(); navigator.vibrate?.(15); onCableMenu(x, y, id); }, LONG_PRESS);
    addEventListener('pointerup', stop);
    addEventListener('pointercancel', stop);
    addEventListener('pointermove', move);
  };
  return (
    <svg className={'cables' + (drag ? ' busy' : '') + (showCables ? '' : ' hidden')} style={{ '--op': cableOpacity } as React.CSSProperties} aria-hidden="true">
      {/* A picked-up cable stays in the page, hidden, until the drag ends: on a touch screen the finger's
          touch events keep going to the element it first touched, and a removed element no longer passes
          them on, so the page could not stop them from scrolling the rack. */}
      {(drag?.moved && !cables.some(c => c.id === drag.moved!.id) ? [...cables, drag.moved] : cables).map(c => {
        const a = pts[keyOf(c.from, true)], b = pts[keyOf(c.to, false)];
        if (!a || !b) return null;
        const d = cablePath(a, b, cableSag);
        const ghost = c.id === drag?.moved?.id, wide = isWide(c.from);
        return (
          <g key={c.id} className={'cable' + (ghost ? ' ghost' : '') + (wide ? ' poly' : '')} onDoubleClick={() => { clearTimeout(pendingClick.current); onDelete(c.id); }}
            onClick={e => clicked(e, c.id)}
            onContextMenu={e => {
              if (jackAt(e.clientX, e.clientY)) return; // a jack's own menu: unplug
              e.preventDefault();
              e.stopPropagation();
              onCableMenu(e.clientX, e.clientY, c.id);
            }}
            onPointerDown={e => {
              press.current = null;
              const j = jackAt(e.clientX, e.clientY);
              if (j) onJackDown(e, j);
              else if (e.pointerType !== 'mouse') { onCableTap(e, c.id); hold(e, c.id); }
              else if (e.button === 0 && e.shiftKey) { e.preventDefault(); e.stopPropagation(); onCableCycle(c.id); }
              else if (e.button === 0) press.current = { x: e.clientX, y: e.clientY };
            }}>
            <path d={d} className="shadow" />
            <path d={d} stroke={c.color} className="core" />
            <path d={d} className="hit" />
            {plug(a, c.color, 'a', keyOf(c.from, true), wide)}{plug(b, c.color, 'b', keyOf(c.to, false), wide)}
          </g>
        );
      })}
      {drag && dragFixed && (
        <g className={'cable dragging' + (dragWide ? ' poly' : '')}>
          <path d={drag.fixedOut ? cablePath(dragFixed, drag.pt, cableSag) : cablePath(drag.pt, dragFixed, cableSag)} stroke={drag.color} className="core" />
          {plug(dragFixed, drag.color, 'a', undefined, dragWide)}{plug(drag.pt, drag.color, 'b', undefined, dragWide)}
        </g>
      )}
    </svg>
  );
}
