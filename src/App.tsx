import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useLatest, useRaf } from './ui/hooks';
import { useHistory } from './ui/useHistory';
import { freshIds, makeModule, recheckTypes, uid } from './core/patch';
import { instrumentName, tidyCategory, withInfo, type Category, type InstrumentInfo } from './core/instrumentInfo';
import { clearScene, recallScene, setKnob, storeScene } from './core/scenes';
import { bypassedSignal, enginePatch, setBypass } from './core/bypass';
import { defOf, editSub, flatJack, flatten, hasSubs, makeSub, moduleName, specOf, ungroup } from './core/subpatch';
import { mapLevels, SubPath } from './core/subPath';
import { useSubView } from './ui/useSubView';
import { SubNav } from './ui/subNav';
import { isShareHash, readShareHash } from './core/shareLink';
import type { Cable, End, ModType, ModuleState, Patch } from './core/types';
import { Engine } from './audio/Engine';
import { addSample, sampleName } from './audio/samples';
import type { Actions } from './ui/context';
import { Defs } from './ui/controls';
import { ModuleHelp } from './ui/help';
import { ModuleMenu, type ModMenuItem } from './ui/moduleMenu';
import { makeClip, pasteClip, readClip, writeClip } from './core/clipboard';
import { hasMidiMaps, MidiMapper, type Learn } from './ui/midiMap';
import { assignMidi, clearMidiCc, removeMidi, setKnobs as setKnobsIn } from './core/moduleOps';
import { polyLayout, type PolyLayout } from './core/poly';
import { InstrumentDialog } from './ui/instrumentDialog';
import { saveToLibrary } from './ui/library';
import { isPresetName } from './presets';
import { Logo } from './ui/logo';
import { ShareDialog } from './ui/share';
import { PresetDialog } from './ui/presetDialog';
import { CableMenu } from './ui/cableMenu';
import { nextCableColor, recolorCable } from './core/cableOps';
import { applyPreset, hasPresets } from './core/modulePresets';
import { SubEditor, type SubChange } from './ui/subEditor';
import { deleteSub, isSavedSub, saveSub } from './ui/subLibrary';
import { LibrariesDialog } from './ui/librariesDialog';
import { SettingsDialog } from './ui/settingsDialog';
import { CABLE_OPACITY, getSettings, setSettings, useSettings } from './ui/settings';
import { LoadMeter } from './ui/loadMeter';
import { ExportDialog } from './ui/exportAudio';
import { AddModuleMenu, InstrumentMenu, isUntitled, type MenuAction } from './ui/presetMenu';
import { Panel, type Lift } from './ui/Panel';
import { Tooltip, type JackTaps } from './ui/tooltip';
import { rackScale, useRackZoom, ZoomControl } from './ui/zoom';
import { useRectSelect } from './ui/rectSelect';

/** Where the instrument's name was kept before it moved into the rack; read once, for racks saved then. */
const NAME_KEY = 'modsynth.name.v1';
const storedName = () => { try { return localStorage.getItem(NAME_KEY) || 'Basic voice'; } catch { return 'Basic voice'; } };
/** Cable colors start at a random place in the palette, chosen once per page load. */
/** Where in the palette new cables start: a different colour each visit. */
const FIRST_COLOR = Math.floor(Math.random() * 1000);

type Pt = { x: number; y: number };
/** fixed: the end that stays put. moved: the cable being re-plugged, if a plugged end was picked up. */
interface Drag { fixed: End; fixedOut: boolean; color: string; pt: Pt; moved?: Cable }

/** The jack at a screen point, even when a cable end is drawn on top of it. */
const jackAt = (x: number, y: number) =>
  document.elementsFromPoint(x, y).map(e => e.closest<HTMLElement>('[data-jack]')).find(Boolean) ?? null;

/** How far from a jack's centre a fingertip may land and still take hold of it, in pixels. */
const TOUCH_REACH = 26;

/** How long a finger must rest on a plugged jack before the press adds a new cable instead of moving the old one, in ms. */
const LONG_PRESS = 450;
/** How far the finger may drift during that time, in pixels. */
const LONG_PRESS_SLOP = 10;
/**
 * How long a mouse click on a cable waits before changing its colour, in ms: long enough for the second
 * click of a double-click (which removes the cable instead) to cancel it.
 */
const CABLE_CLICK_WAIT = 300;
/** How far the mouse may move between pressing and releasing for a click on a cable to count, in pixels. */
const CLICK_SLOP = 4;
/** Two touches on the same jack or cable within this many ms, this many pixels apart, are a double tap. */
const DOUBLE_TAP = 400, DOUBLE_TAP_REACH = 24;

/** Controls a touch keeps for itself even when a jack is within reach. */
const TOUCH_OWN = 'button,input,select,textarea,a,.overlay,.knob,.kb,.wave,.mod-head,[role=slider]';

/**
 * The jack nearest a touch point, within a fingertip's reach: fingers rarely land exactly on a 28 px jack.
 * dir limits it to inputs ('i') or outputs ('o'), as when dropping a cable end.
 */
function jackNear(x: number, y: number, dir?: 'i' | 'o') {
  const hit = jackAt(x, y);
  if (hit && (!dir || hit.dataset.dir === dir)) return hit;
  let best: HTMLElement | null = null, bestD = TOUCH_REACH;
  for (const j of document.querySelectorAll<HTMLElement>(dir ? `[data-jack][data-dir="${dir}"]` : '[data-jack]')) {
    const r = j.getBoundingClientRect();
    const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
    if (d < bestD) { best = j; bestD = d; }
  }
  return best;
}

/** Taps on jacks open their tooltips on a touch screen, finding jacks as the cable gestures do. */
const JACK_TAPS: JackTaps = {
  find: (x, y, t) => (t instanceof Element && t.closest(TOUCH_OWN) ? null : jackNear(x, y)),
  holdMs: LONG_PRESS, slop: LONG_PRESS_SLOP, doubleMs: DOUBLE_TAP,
};

/** What a cable connects, for its menu's title: “VCO Saw → VCF In”. */
function cableTitle(p: Patch, c: Cable) {
  const end = (e: End, out: boolean) => {
    const m = p.modules.find(x => x.id === e.m);
    if (!m) return e.p;
    const d = defOf(m);
    return `${d.name} ${(out ? d.outputs : d.inputs).find(x => x.id === e.p)?.label ?? e.p}`;
  };
  return `${end(c.from, true)} → ${end(c.to, false)}`;
}

const keyOf = (e: End, out: boolean) => `${e.m}:${e.p}:${out ? 'o' : 'i'}`;

/** A cable's curve from a to b, drooping by droop (1 = normal, from the settings). */
function cablePath(a: Pt, b: Pt, droop = 1) {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  const sag = Math.min(30 + d * 0.28, 220) * droop;
  return `M${a.x} ${a.y} C${a.x} ${a.y + sag} ${b.x} ${b.y + sag} ${b.x} ${b.y}`;
}

function Cables({ rack, jacks, cables, poly, drag, onDelete, onJackDown, onCableTap, onCableMenu, onCableCycle }: {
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

  /** A plug; jack names the jack it sits in, so its centre can show that jack's signal. */
  const plug = (p: Pt, color: string, k: string, jack?: string) => (
    <g key={k} className="plug" transform={`translate(${p.x} ${p.y})`} data-sig={jack}>
      <circle r={9} fill={color} stroke="#0008" strokeWidth={1.5} />
      <circle r={4} className="sig" />
    </g>
  );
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
        const ghost = c.id === drag?.moved?.id;
        return (
          <g key={c.id} className={'cable' + (ghost ? ' ghost' : '') + (poly.outChannels(c.from.m, c.from.p) > 1 ? ' poly' : '')} onDoubleClick={() => { clearTimeout(pendingClick.current); onDelete(c.id); }}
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
            {plug(a, c.color, 'a', keyOf(c.from, true))}{plug(b, c.color, 'b', keyOf(c.to, false))}
          </g>
        );
      })}
      {drag && dragFixed && (
        <g className="cable dragging">
          <path d={drag.fixedOut ? cablePath(dragFixed, drag.pt, cableSag) : cablePath(drag.pt, dragFixed, cableSag)} stroke={drag.color} className="core" />
          {plug(dragFixed, drag.color, 'a')}{plug(drag.pt, drag.color, 'b')}
        </g>
      )}
    </svg>
  );
}

const has = (patch: Patch, ft: ModType, fps: string[], tt: ModType, tp: string, extra?: (c: Cable, flat: Patch) => boolean) => {
  const p = flatten(patch); // modules inside sub-patches still count
  const type = (id: string) => p.modules.find(m => m.id === id)?.type;
  return p.cables.some(c => type(c.from.m) === ft && fps.includes(c.from.p) && type(c.to.m) === tt && c.to.p === tp && (!extra || extra(c, p)));
};

/** The whole app: toolbar, rack with cables, tutorial guide and dialogs. */
export default function App({ engine, initial, onChange }: { engine: Engine; initial: Patch; onChange(p: Patch): void }) {
  // A rack saved before names were kept in it takes the name saved beside it
  const history = useHistory(initial.name !== undefined ? initial : withInfo(initial, { name: storedName() }));
  const { value: root, set: setRoot, begin, change: changeRoot, discard, undo, redo } = history;
  // The rack shows the rack itself or the inside of a sub-patch; edits go through the view (see useSubView)
  const view = useSubView({ root, setRoot, changeRoot });
  const { here, hereRef, patch, setPatch, change } = view;
  const rootRef = useLatest(root);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useLatest(drag);
  /** The cable drag's touch handlers while one is under way: touch events keep it going if Safari cancels the pointer. */
  /** Locks scrolling for a touch that starts a drag on the given element (set by the touch-lock effect). */
  const touchLock = useRef<((el: Element) => void) | null>(null);
  const touchDrag = useRef<{ move(x: number, y: number): void; end(x: number, y: number, cancelled: boolean): void } | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  /** Modules being dragged: the rack order they would land in (shown live), and where each one floats. */
  const [modDrag, setModDrag] = useState<{ order: string[]; lifts: Record<string, Lift> } | null>(null);
  /** Selected modules, for copy, duplicate and remove. May hold ids of modules that are gone: use sel(). */
  const [selected, setSelected] = useState<string[]>([]);
  const selectedRef = useLatest(selected);
  const getSelected = useCallback(() => selectedRef.current, [selectedRef]);
  /** Where a press on a module name started, to tell a click (select) from a drag (move), and the touch long-press timer. */
  const modPress = useRef<{ mid: string; x: number; y: number; add: boolean; timer: number } | null>(null);
  /** The open module menu: where, and for which module. */
  const [modMenu, setModMenu] = useState<{ x: number; y: number; mid: string } | null>(null);
  const closeModMenu = useCallback(() => setModMenu(null), []);
  /** The knob waiting to learn a MIDI controller. */
  const [learn, setLearn] = useState<Learn | null>(null);
  /** When a MIDI controller last moved a knob, to make one undo step per gesture. */
  const midiMoved = useRef(0);
  const learnRef = useLatest(learn);
  /** The open cable menu: where, and for which cable. */
  const [cableMenu, setCableMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const closeCableMenu = useCallback(() => setCableMenu(null), []);
  const [msg, setMsg] = useState('');
  const audioOn = useSyncExternalStore(engine.subscribe, engine.isRunning);
  const audioOff = !audioOn && engine.isOff();
  const [libOpen, setLibOpen] = useState(false);
  /** The Share link or Export audio dialog, when open. */
  const [dialog, setDialog] = useState<'share' | 'export' | null>(null);
  const closeDialog = useCallback(() => setDialog(null), []);
  /** The module whose Presets dialog is open, by id, or null. */
  const [presetFor, setPresetFor] = useState<string | null>(null);
  const closePresets = useCallback(() => setPresetFor(null), []);
  /** The instrument's name, kept in the rack so Undo covers it; Untitled when it has none. */
  const name = instrumentName(root);
  /**
   * Changes the instrument's name or description from the Instrument properties dialog. fresh starts a
   * new undo step (the first change after a field gets focus), so a burst of typing undoes in one step.
   */
  const editInfo = useCallback((info: InstrumentInfo, fresh: boolean) => {
    if (fresh) begin();
    setRoot(p => withInfo(p, info));
  }, [begin, setRoot]);
  const closeLib = useCallback(() => setLibOpen(false), []);
  const settings = useSettings();
  const guideOpen = settings.showGuide;
  /** Shows or hides the guide panel; the choice is kept with the other settings. */
  const showGuide = (on: boolean) => setSettings({ showGuide: on });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [subLibsOpen, setSubLibsOpen] = useState(false);
  const closeSubLibs = useCallback(() => setSubLibsOpen(false), []);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const [helpType, setHelpType] = useState<ModType | null>(null);
  const closeHelp = useCallback(() => setHelpType(null), []);
  const { scroller, box, rack, zoom, zoomTo } = useRackZoom();
  const patchRef = useLatest(patch);
  /** The sub-patches in the rack, whose jacks lead to modules inside. */
  const subIds = useMemo(() => new Set(patch.modules.filter(m => m.sub).map(m => m.id)), [patch]);
  const [jacks] = useState(() => new Map<string, HTMLElement>());
  const [shownSignal] = useState(() => new Map<string, number>());
  // Light every jack, and the plugs in it, by the signal at it. Readings fall back slowly so short peaks stay visible.
  useRaf(() => {
    for (const [key, el] of jacks) {
      const dirAt = key.lastIndexOf(':'), portAt = key.lastIndexOf(':', dirAt - 1);
      const m = key.slice(0, portAt), p = key.slice(portAt + 1, dirAt), out = key.slice(dirAt + 1) === 'o';
      // A sub-patch's jack lights by the inner jack behind it; inside a sub-patch, ids get its prefix
      const fe = subIds.has(m) ? flatJack(patchRef.current, m, p, out) : { m, p };
      const now = fe ? engine.signal(hereRef.current.prefix + fe.m, fe.p, out) : 0;
      const prev = shownSignal.get(key) ?? 0, v = Math.floor(Math.max(now, prev * 0.85) * 50) / 50; // floor, so a fading light reaches 0
      if (v === prev) continue;
      shownSignal.set(key, v);
      el.style.setProperty('--sig', String(v));
    }
    for (const el of rack.current?.querySelectorAll<SVGGElement>('.plug[data-sig]') ?? []) {
      const v = String(shownSignal.get(el.dataset.sig!) ?? 0);
      if (el.style.getPropertyValue('--sig') !== v) el.style.setProperty('--sig', v);
    }
  });
  const color = useRef(FIRST_COLOR);
  /** The colour for a new cable: the palette's colours in turn. */
  const nextColor = () => { const pal = getSettings().cablePalette; return pal[color.current++ % pal.length]; };
  const flashTimer = useRef(0);
  const longPress = useRef(0);
  /** The last touch on a jack or cable, to spot a double tap: what was touched, when and where. */
  const lastTap = useRef({ key: '', t: 0, x: 0, y: 0 });

  // The engine plays the patch with bypassed modules taken out (see core/bypass.ts)
  useEffect(() => { engine.sync(enginePatch(root)); onChange(root); }, [engine, root, onChange]);
  // Touch: a finger that lands on a jack (even under a cable end), knob, module header, keyboard or
  // sample view drags it instead of scrolling the page. While such a drag lasts, scrolling is locked:
  // the rack gets the touch-lock class (overflow hidden), and touchmove is cancelled both on the window
  // and on the touched element itself, because picking up a cable removes the element under the finger
  // and its touch events then no longer reach the window. The lock ends when the finger lifts.
  useEffect(() => {
    const root = document.documentElement;
    let target: Element | null = null;
    // Each touch event can arrive twice (on the touched element and on the window): handle it once
    const seen = new WeakSet<TouchEvent>();
    const move = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
      if (seen.has(e)) return;
      seen.add(e);
      const t = e.touches[0];
      if (t) touchDrag.current?.move(t.clientX, t.clientY);
    };
    const unlock = () => {
      if (!root.classList.contains('touch-lock')) return;
      root.classList.remove('touch-lock');
      removeEventListener('touchmove', move, true);
      target?.removeEventListener('touchmove', move as EventListener);
      target?.removeEventListener('touchend', end as EventListener);
      target?.removeEventListener('touchcancel', end as EventListener);
      target = null;
    };
    const end = (e: TouchEvent) => {
      if (e.touches.length || seen.has(e)) return;
      seen.add(e);
      const t = e.changedTouches[0];
      if (t) touchDrag.current?.end(t.clientX, t.clientY, e.type === 'touchcancel');
      unlock();
    };
    const lock = (el: Element) => {
      if (target === el && root.classList.contains('touch-lock')) return;
      unlock();
      root.classList.add('touch-lock');
      target = el;
      addEventListener('touchmove', move, { passive: false, capture: true });
      el.addEventListener('touchmove', move as EventListener, { passive: false });
      el.addEventListener('touchend', end as EventListener);
      el.addEventListener('touchcancel', end as EventListener);
    };
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1) { unlock(); return; } // two fingers still scroll and zoom
      const t = e.touches[0], el = e.target as Element | null;
      if (!el || el.closest?.('button,input,select,textarea,a,.overlay')) return;
      if (el.closest?.('.jk,.knob,.mod-head,.kb,.wave') || jackNear(t.clientX, t.clientY)) {
        e.preventDefault();
        lock(el);
      }
    };
    touchLock.current = lock;
    const opts = { passive: false, capture: true };
    addEventListener('touchstart', start, opts);
    addEventListener('touchend', end, true);
    addEventListener('touchcancel', end, true);
    // Lifting the finger also sends pointerup, which releases the lock as a fallback. Not pointercancel:
    // Safari may send that in the middle of a drag, and the drag goes on with touch events.
    addEventListener('pointerup', unlock, true);
    return () => {
      unlock();
      touchLock.current = null;
      removeEventListener('touchstart', start, opts);
      removeEventListener('touchend', end, true);
      removeEventListener('touchcancel', end, true);
      removeEventListener('pointerup', unlock, true);
    };
  }, [touchDrag]);
  useEffect(() => {
    // Every touch, click or key: audio may start only from one (iPad counts the end of a touch)
    // Restarts only from the events that let a page start sound on an iPad: the end of a tap, a click, a key
    const starts = new Set(['touchend', 'click', 'keydown']);
    const wake = (e: Event) => engine.gesture(starts.has(e.type));
    const kinds = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const;
    kinds.forEach(k => addEventListener(k, wake, true));
    return () => kinds.forEach(k => removeEventListener(k, wake, true));
  }, [engine]);

  const flash = useCallback((t: string) => {
    setMsg(t);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setMsg(''), 4000);
  }, []);

  // Say so when the audio output was restarted because the sound was lagging (see audio/outputDelay.ts)
  // (A restart because the page came back happens quietly: nothing was heard late yet.)
  useEffect(() => engine.outputDelay?.onLag(delay => {
    flash(`The sound has fallen ${Math.round(delay * 1000)} ms behind. If it stays behind, press Restart audio now in Settings.`);
  }), [engine, flash]);

  /** Module libraries were installed or removed: check the rack's module types again (not undoable), and say msg. */
  const libraryChanged = useCallback((msg: string) => {
    setRoot(recheckTypes);
    flash(msg);
  }, [setRoot, flash]);

  /**
   * Replaces the whole rack, with its name, description and category, in one undoable step. info: for
   * an example instrument, whose description and category are kept beside it; otherwise the rack's
   * own. Fresh ids keep the audio engine from reusing old modules.
   */
  const load = useCallback((p: Patch, n: string, info?: { desc?: string; category?: Category }) => {
    changeRoot(() => withInfo(freshIds(p), { name: n, desc: info?.desc ?? p.desc ?? '', category: info?.category ?? tidyCategory(p.category) ?? '' }));
    view.go(SubPath.ROOT);
    flash(`Loaded “${n}”.`);
  }, [changeRoot, flash, view]);

  /**
   * Saves under the current name in one step. An untitled rack, or a built-in instrument (which must
   * be renamed before it is saved), opens Instrument properties to name it.
   */
  const quickSave = useCallback(() => {
    if (isUntitled(name)) { setLibOpen(true); return; }
    if (isPresetName(name)) { setLibOpen(true); flash(`“${name}” is a built-in instrument. Give it a name of your own to save it.`); return; }
    flash(saveToLibrary(name, root) ? `Saved “${name}” in this browser.` : 'This browser would not let the page store data. Use Export file instead.');
  }, [name, root, flash]);

  const menuAction = (a: MenuAction) => {
    if (a === 'manage') setLibOpen(true);
    else if (a === 'new') load({ modules: [], cables: [] }, 'Untitled');
    else change(p => ({ ...p, cables: [] }));
  };

  // Opening a share link loads its rack (as an undoable step, so the previous rack is one Undo away),
  // then clears the address so a reload does not load it again over later changes
  useEffect(() => {
    const open = async () => {
      if (!isShareHash(location.hash)) return;
      const shared = await readShareHash(location.hash);
      window.history.replaceState(null, '', location.pathname + location.search);
      if (!shared) { flash('That share link is damaged: it may have been cut short when it was copied.'); return; }
      load(shared.patch, shared.name);
      flash(`Opened the shared instrument “${shared.name}”. Undo brings back the rack you had.`);
    };
    void open();
    addEventListener('hashchange', open);
    return () => removeEventListener('hashchange', open);
  }, [load, flash]);

  /** Whether this touch on key (a jack or cable) follows a touch on the same one closely enough to be a double tap. */
  const isDoubleTap = useCallback((key: string, e: { clientX: number; clientY: number }) => {
    const last = lastTap.current, now = performance.now();
    const hit = last.key === key && now - last.t < DOUBLE_TAP && Math.hypot(e.clientX - last.x, e.clientY - last.y) < DOUBLE_TAP_REACH;
    lastTap.current = hit ? { key: '', t: 0, x: 0, y: 0 } : { key, t: now, x: e.clientX, y: e.clientY };
    return hit;
  }, []);

  /** Maps a MIDI controller to a knob, taking it away from any other knob it moved. */
  const learned = useCallback((l: Learn, map: { cc: number; ch: number }) => {
    setLearn(null);
    // The controller leaves any knob it played, in the rack or inside any sub-patch
    changeRoot(r => l.at.update(mapLevels(r, q => clearMidiCc(q, map)), q => assignMidi(q, l.m, l.p, map)));
    const m = l.at.in(rootRef.current)?.modules.find(x => x.id === l.m);
    const pd = m && defOf(m).params.find(x => x.id === l.p);
    flash(`MIDI CC ${map.cc} (channel ${map.ch}) now plays ${m ? defOf(m).name : ''} ${pd?.label ?? l.p}.`);
  }, [changeRoot, flash, rootRef]);

  /** A knob moved by its MIDI controller, wherever it is: one undo step per gesture, a second apart. */
  const midiMove = useCallback((at: SubPath, m: string, p: string, v: number) => {
    if (performance.now() - midiMoved.current > 1000) begin();
    midiMoved.current = performance.now();
    setRoot(r => at.update(r, q => setKnob(q, m, p, v)));
  }, [begin, setRoot]);

  /** Removes one cable (undoable), with a buzz and a note on touch screens. */
  const removeCable = useCallback((id: string) => {
    change(p => ({ ...p, cables: p.cables.filter(c => c.id !== id) }));
    navigator.vibrate?.(15);
    flash('Cable removed. Undo brings it back.');
  }, [change, flash]);

  const toRack = useCallback((x: number, y: number): Pt => {
    const r = rack.current!.getBoundingClientRect(), z = rackScale(rack.current!);
    return { x: (x - r.left) / z, y: (y - r.top) / z };
  }, [rack]);

  /** Adds a cable alongside any already on either jack; returns false if it was refused. record=false when the undo snapshot was already taken. */
  const connect = useCallback((from: End, to: End, c: string, record = true) => {
    const p = patchRef.current;
    const fm = p.modules.find(m => m.id === from.m), tm = p.modules.find(m => m.id === to.m);
    if (!fm || !tm) return false;
    if (p.cables.some(x => x.from.m === from.m && x.from.p === from.p && x.to.m === to.m && x.to.p === to.p)) return false;
    (record ? change : setPatch)(p => ({ ...p, cables: [...p.cables, { id: uid('c'), from, to, color: c }] }));
    return true;
  }, [change, patchRef, setPatch]);

  /** The selected modules that are still in the rack, in rack order. */
  const sel = useCallback(() => {
    const ids = new Set(selectedRef.current);
    return patchRef.current.modules.filter(m => ids.has(m.id)).map(m => m.id);
  }, [patchRef, selectedRef]);

  /** "KICK" for one module, "3 modules" for more: of modules in the rack (ids), or of the given module states. */
  const what = useCallback((ids: string[] | ModuleState[]) => {
    if (ids.length !== 1) return `${ids.length} modules`;
    const m = typeof ids[0] === 'string' ? patchRef.current.modules.find(x => x.id === ids[0]) : ids[0];
    return m ? defOf(m).name : 'the module';
  }, [patchRef]);

  /** Scrolls the first of the given modules into view once it is drawn. */
  const reveal = useCallback((ids: string[]) => {
    requestAnimationFrame(() => rack.current?.querySelector(`[data-mod="${ids[0]}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }));
  }, [rack]);
  /** Selects one module and scrolls it into view, as from the load meter's list. */
  const revealOne = useCallback((id: string) => { view.go(SubPath.ROOT); setSelected([id]); reveal([id]); }, [reveal, view]);

  /** Shows the inside of sub-patch id of the shown patch in the rack. */
  const openSub = useCallback((id: string) => {
    if (!patchRef.current.modules.find(m => m.id === id)?.sub) return;
    view.go(hereRef.current.child(id));
    setSelected([]);
    setModDrag(null);
    scroller.current?.scrollTo({ top: 0, left: 0 });
  }, [patchRef, hereRef, scroller, view]);
  /** Goes out to level n of the path (0 is the rack), selecting the sub-patch just left. */
  const leaveTo = useCallback((n: number) => {
    const p = hereRef.current, left = p.ids[n];
    if (left === undefined) return;
    view.go(p.take(n));
    setSelected([left]);
    requestAnimationFrame(() => rack.current?.querySelector(`[data-mod="${left}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  }, [hereRef, rack, view]);

  const copyMods = useCallback((ids: string[]) => {
    if (!ids.length) return;
    writeClip(makeClip(patchRef.current, ids));
    flash(`Copied ${what(ids)}. Paste with Ctrl+V (⌘V), or from the menu on a module name.`);
  }, [patchRef, flash, what]);

  /** Adds the clipboard's modules after module `after` (or at the end), and selects them. */
  const pasteMods = useCallback((after: string | null, withCables: boolean) => {
    const clip = readClip();
    if (!clip) { flash('Nothing to paste yet: copy a module first.'); return; }
    const r = pasteClip(patchRef.current, clip, after, withCables);
    change(() => r.patch);
    setSelected(r.ids);
    reveal(r.ids);
    flash(`Pasted ${what(clip.modules)}${withCables ? ' with cables' : ''}. Undo removes ${r.ids.length === 1 ? 'it' : 'them'}.`);
  }, [patchRef, change, flash, what, reveal]);

  /** Copies the modules right after the last of them, with their own settings, and selects the copies. */
  const duplicateMods = useCallback((ids: string[], withCables: boolean) => {
    if (!ids.length) return;
    const r = pasteClip(patchRef.current, makeClip(patchRef.current, ids), ids[ids.length - 1], withCables);
    change(() => r.patch);
    setSelected(r.ids);
    reveal(r.ids);
    flash(`Duplicated ${what(ids)}${withCables ? ' with its input cables' : ''}.`);
  }, [patchRef, change, flash, what, reveal]);

  /** Bypasses the modules, or brings them back when they all are bypassed already, as one undo step. */
  const toggleBypass = useCallback((ids: string[]) => {
    if (!ids.length) return;
    const on = !ids.every(id => patchRef.current.modules.find(m => m.id === id)?.bypass);
    change(p => setBypass(p, ids, on));
    flash(on ? `Bypassed ${what(ids)}: effects pass their input straight through, other modules are silent. Ctrl+E brings ${ids.length === 1 ? 'it' : 'them'} back.` : `${what(ids)} back in the sound.`);
  }, [patchRef, change, flash, what]);

  /** The sub-patch whose Edit dialog is open; isNew when it was just made. */
  /** at: the path to the patch holding it, which need not be the one shown (Edit from inside the sub-patch). */
  const [subEdit, setSubEdit] = useState<{ id: string; isNew: boolean; at: SubPath } | null>(null);
  const closeSubEdit = useCallback(() => setSubEdit(null), []);
  /** The whole patch when the Edit dialog opened, and whether its changes have an undo step yet. */
  const subEditStart = useRef<{ patch: Patch; begun: boolean } | null>(null);
  useEffect(() => { subEditStart.current = subEdit ? { patch: rootRef.current, begun: false } : null; }, [subEdit, rootRef]);
  /**
   * Applies a change made in the Edit dialog. All of one visit's changes make one undo step; those made
   * right after wrapping join the wrap's own step, so one undo unpacks the new sub-patch.
   */
  const changeSub = useCallback((c: SubChange) => {
    const st = subEditStart.current;
    if (!subEdit || !st) return;
    if (!subEdit.isNew && !st.begun) { begin(); st.begun = true; }
    setRoot(r => subEdit.at.update(r, p => editSub(p, subEdit.id, c)));
  }, [subEdit, begin, setRoot]);
  /** Cancel in the Edit dialog: back to how the patch was when it opened, leaving no undo step. */
  const cancelSub = useCallback(() => {
    const st = subEditStart.current;
    if (!st) return;
    setRoot(st.patch);
    if (st.begun) discard();
  }, [setRoot, discard]);

  /** Wraps modules into a new sub-patch where the first of them was, selects it and opens its Edit dialog. */
  const groupMods = useCallback((ids: string[]) => {
    if (!ids.length) return;
    const id = uid('sub');
    change(p => makeSub(p, p.modules.filter(m => ids.includes(m.id)).map(m => m.id), 'SUB', id));
    setSelected([id]);
    setSubEdit({ id, isNew: true, at: hereRef.current });
    flash(`Wrapped ${what(ids)} into a sub-patch. Undo unpacks ${ids.length === 1 ? 'it' : 'them'} again.`);
  }, [change, flash, what, hereRef]);

  /** Unpacks the sub-patches among ids back into their modules, and selects those. */
  const ungroupMods = useCallback((ids: string[]) => {
    const subs = patchRef.current.modules.filter(m => ids.includes(m.id) && m.sub).map(m => m.id);
    if (!subs.length) { flash('Only a sub-patch can be ungrouped.'); return; }
    let p = patchRef.current, all: string[] = [];
    for (const id of subs) { const r = ungroup(p, id, t => uid(t)); p = r.patch; all = [...all, ...r.ids]; }
    change(() => p);
    setSelected(all);
    flash(`Unpacked ${subs.length === 1 ? 'the sub-patch' : `${subs.length} sub-patches`} into ${all.length} modules. Ctrl+G wraps them again.`);
  }, [change, flash, patchRef]);

  /** Initializes or randomizes the knobs of modules (see core/moduleOps), as one undo step. */
  const setKnobs = useCallback((ids: string[], random: boolean) => {
    change(p => setKnobsIn(p, ids, random));
    flash(`${random ? 'Randomized' : 'Initialized'} ${what(ids)}. Undo brings the old settings back.`);
  }, [change, flash, what]);

  const removeMods = useCallback((ids: string[]) => {
    if (!ids.length) return;
    const set = new Set(ids);
    const name = what(ids);
    change(p => ({ ...p, modules: p.modules.filter(m => !set.has(m.id)), cables: p.cables.filter(c => !set.has(c.from.m) && !set.has(c.to.m)) }));
    setSelected([]);
    flash(`Removed ${name}. Undo brings ${ids.length === 1 ? 'it' : 'them'} back.`);
  }, [change, flash, what]);

  const actions: Actions = useMemo(() => ({
    engine,
    begin,
    setParam: (mid, k, v) => setPatch(p => setKnob(p, mid, k, v)), // a SCENES module's own knobs also move the knobs it stores
    storeScene: (mid, slot) => change(p => storeScene(p, mid, slot)),
    recallScene: (mid, slot) => change(p => recallScene(p, mid, slot)),
    clearScene: (mid, slot) => change(p => clearScene(p, mid, slot)),
    setCode: (mid, code) => change(p => ({ ...p, modules: p.modules.map(m => (m.id === mid ? { ...m, code } : m)) })),
    setName: (mid, raw) => {
      const name = moduleName(raw);
      change(p => ({ ...p, modules: p.modules.map(m => (m.id !== mid ? m : name ? { ...m, name } : (({ name: _n, ...rest }) => rest)(m))) }));
    },
    libraryChanged,
    reg: (key, el) => { if (el) jacks.set(key, el); else jacks.delete(key); },
    cableColor: (mid, port, out) => {
      const at = patchRef.current.cables.filter(c => { const e = out ? c.from : c.to; return e.m === mid && e.p === port; });
      return at[at.length - 1]?.color;
    },
    remove: mid => change(p => ({ ...p, modules: p.modules.filter(m => m.id !== mid), cables: p.cables.filter(c => c.from.m !== mid && c.to.m !== mid) })),
    unplugJack: (mid, port, out) => change(p => ({
      ...p, cables: p.cables.filter(c => !(out ? c.from.m === mid && c.from.p === port : c.to.m === mid && c.to.p === port)),
    })),
    jackDown: (e, m, p, out) => {
      if (e.button !== 0) return;
      if (dragRef.current) { e.preventDefault(); e.stopPropagation(); return; } // one drag at a time: letting go ends it
      e.preventDefault();
      e.stopPropagation();
      const pt = toRack(e.clientX, e.clientY);
      const cs = patchRef.current.cables;
      // The cable plugged here: with several, the most recently patched one
      const ex = [...cs].reverse().find(c => (out ? c.from : c.to).m === m && (out ? c.from : c.to).p === p);
      // Touch and pen: a double tap on a plugged jack pulls out its newest cable, as a right-click does
      if (ex && e.pointerType !== 'mouse' && isDoubleTap(`${m}:${p}:${out ? 'o' : 'i'}`, e)) {
        window.clearTimeout(longPress.current);
        removeCable(ex.id);
        return;
      }
      if (!ex || e.ctrlKey || e.metaKey) {
        // New cable from this jack: an empty one, or with Ctrl / ⌘ one that keeps its existing cables
        setDrag({ fixed: { m, p }, fixedOut: out, color: nextColor(), pt });
      } else {
        // Pick up this end of the cable; the far end stays plugged in
        begin();
        setPatch(q => ({ ...q, cables: q.cables.filter(c => c.id !== ex.id) }));
        setDrag(out ? { fixed: ex.to, fixedOut: false, color: ex.color, pt, moved: ex } : { fixed: ex.from, fixedOut: true, color: ex.color, pt, moved: ex });
        // Touch and pen have no Ctrl key: holding the finger still instead puts the cable back and
        // starts a new one from this jack
        window.clearTimeout(longPress.current);
        if (e.pointerType !== 'mouse') {
          const jack = jackNear(e.clientX, e.clientY);
          longPress.current = window.setTimeout(() => {
            const d = dragRef.current;
            if (d?.moved?.id !== ex.id || Math.hypot(d.pt.x - pt.x, d.pt.y - pt.y) > LONG_PRESS_SLOP) return;
            setPatch(q => ({ ...q, cables: [...q.cables, ex] }));
            discard(); // the new cable makes its own undo step when it is plugged in
            setDrag({ fixed: { m, p }, fixedOut: out, color: nextColor(), pt: d.pt });
            navigator.vibrate?.(15);
            if (jack) { jack.classList.remove('lp'); void jack.offsetWidth; jack.classList.add('lp'); }
          }, LONG_PRESS);
        }
      }
    },
    help: t => setHelpType(t),
    setSample: (mid, id) => change(p => ({ ...p, modules: p.modules.map(m => (m.id === mid ? { ...m, sample: id || undefined } : m)) })),
    loadSample: (mid, file) => {
      engine.resume();
      flash(`Loading “${file.name}”…`);
      file.arrayBuffer()
        .then(bytes => addSample(engine.ctx, file.name, bytes))
        .then(({ id, saved }) => {
          change(p => ({ ...p, modules: p.modules.map(m => (m.id === mid ? { ...m, sample: id } : m)) }));
          flash(saved ? `Loaded “${sampleName(id)}”.` : `Loaded “${sampleName(id)}”, but this browser will not keep it after a reload. Export the instrument to keep it.`);
        })
        .catch((err: Error) => flash(err.message || 'That file could not be loaded.'));
    },
    modDown: (e, mid) => {
      if (e.button !== 0) return;
      e.preventDefault();
      setMoving(mid);
      window.clearTimeout(modPress.current?.timer);
      const { clientX: x, clientY: y } = e;
      // Touch and pen have no right button: holding a finger still on the name opens the module menu
      const timer = e.pointerType === 'mouse' ? 0 : window.setTimeout(() => {
        modPress.current = null;
        setMoving(null);
        navigator.vibrate?.(15);
        setModMenu({ x, y, mid });
      }, LONG_PRESS);
      modPress.current = { mid, x, y, add: e.shiftKey || e.ctrlKey || e.metaKey, timer };
    },
    midiLearn: (mid, p) => {
      engine.resume();
      setLearn({ m: mid, p, at: hereRef.current });
      flash('Move a knob or slider on your MIDI controller to play this knob. Esc cancels.');
    },
    midiUnmap: (mid, p) => change(q => removeMidi(q, mid, p)),
    modMenu: (x, y, mid) => {
      window.clearTimeout(modPress.current?.timer);
      modPress.current = null;
      setMoving(null);
      setModMenu({ x, y, mid });
    },
    engineId: mid => hereRef.current.prefix + mid,
    openSub,
  }), [engine, begin, change, discard, flash, jacks, patchRef, setPatch, dragRef, toRack, isDoubleTap, removeCable, hereRef, openSub, libraryChanged]);

  // Touch and pen: a press within reach of a jack starts the cable drag from that jack, even when the
  // contact point is on its label, the panel or a cable end rather than exactly on the jack.
  const jackDownRef = useLatest(actions.jackDown);
  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || !e.isPrimary) return;
      const t = e.target as Element | null;
      if (t?.closest?.(TOUCH_OWN)) return;
      const j = jackNear(e.clientX, e.clientY);
      if (!j) return;
      if (t) touchLock.current?.(t); // before the drag re-renders the rack
      jackDownRef.current(e, j.dataset.m!, j.dataset.p!, j.dataset.dir === 'o'); // also stops the event
    };
    addEventListener('pointerdown', down, true);
    return () => removeEventListener('pointerdown', down, true);
  }, [jackDownRef, touchLock]);

  // Cable dragging
  const dragging = drag !== null;
  useEffect(() => {
    if (!dragging) return;
    const mv = (e: PointerEvent) => setDrag(d => d && { ...d, pt: toRack(e.clientX, e.clientY) });
    /** Ends the drag. A picked-up cable that was not re-plugged goes back to its jack, and its undo step is dropped. */
    const finish = (plugged: boolean) => {
      const d = dragRef.current;
      setDrag(null);
      if (!d?.moved || plugged) return;
      const back = d.moved;
      setPatch(q => ({ ...q, cables: [...q.cables, back] }));
      discard();
    };
    /** Drops the cable end at a point: exactly on a jack for a mouse, within a fingertip's reach for touch. */
    let done = false;
    const drop = (x: number, y: number, touch: boolean) => {
      if (done) return;
      done = true;
      const d = dragRef.current;
      const el = !d ? null : touch ? jackNear(x, y, d.fixedOut ? 'i' : 'o') : jackAt(x, y);
      if (!d || !el) return finish(false); // let go away from a jack
      const end = { m: el.dataset.m!, p: el.dataset.p! }, out = el.dataset.dir === 'o';
      finish(out !== d.fixedOut && connect(out ? end : d.fixed, out ? d.fixed : end, d.color, !d.moved));
    };
    const up = (e: PointerEvent) => drop(e.clientX, e.clientY, e.pointerType !== 'mouse');
    const cancel = () => { if (!done) { done = true; finish(false); } }; // window left, Escape, or touch taken over
    // Safari may cancel a touch's pointer events mid-drag when it guesses the finger is scrolling; the
    // drag then goes on with the touch events (see the touch lock), so only a mouse or pen cancel ends it
    const pcancel = (e: PointerEvent) => { if (e.pointerType !== 'touch') cancel(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') cancel(); };
    touchDrag.current = {
      move: (x, y) => setDrag(d => d && { ...d, pt: toRack(x, y) }),
      end: (x, y, cancelled) => (cancelled ? cancel() : drop(x, y, true)),
    };
    addEventListener('pointermove', mv);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', pcancel);
    addEventListener('blur', cancel);
    addEventListener('keydown', esc);
    return () => {
      touchDrag.current = null;
      removeEventListener('pointermove', mv);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', pcancel);
      removeEventListener('blur', cancel);
      removeEventListener('keydown', esc);
    };
  }, [dragging, connect, dragRef, discard, setPatch, touchDrag, toRack]);

  // Module reordering
  useEffect(() => {
    if (!moving) return;
    /**
     * The drag once the pointer has moved past the click distance. ids: the modules carried, in rack order;
     * the grabbed one alone, or the whole selection when the grabbed module is part of it. They float side
     * by side, each offs[i] screen pixels right of where the grabbed module would be.
     */
    let d: { ids: string[]; offs: number[]; order: string[]; x: number; y: number; gx: number; gy: number } | null = null;
    let raf = 0;
    const show = () => {
      if (!d) { setModDrag(null); return; }
      const lifts: Record<string, Lift> = {};
      d.ids.forEach((id, i) => { lifts[id] = { x: d!.x + d!.offs[i], y: d!.y, gx: d!.gx, gy: d!.gy }; });
      setModDrag({ order: d.order, lifts });
    };
    /**
     * Makes room for the dragged modules next to the module under the pointer: before it while the pointer
     * is on its left half, after it on its right half. Moving the dragged modules past a neighbour shifts
     * that neighbour's middle away from the pointer, so the order stays put even when they differ in width.
     */
    const reorder = () => {
      if (!d) return;
      const el = (document.elementFromPoint(d.x, d.y) as HTMLElement | null)?.closest<HTMLElement>('[data-mod]');
      const target = el?.dataset.mod;
      if (!target || d.ids.includes(target) || !d.order.includes(target)) return;
      const r = el!.getBoundingClientRect();
      const order = d.order.filter(id => !d!.ids.includes(id));
      order.splice(order.indexOf(target) + (d.x > r.left + r.width / 2 ? 1 : 0), 0, ...d.ids);
      if (order.some((id, i) => id !== d!.order[i])) d.order = order;
    };
    /** Scrolls the rack while the pointer is near its top or bottom edge, so a module can be carried anywhere. */
    const autoScroll = () => {
      raf = 0;
      const s = scroller.current;
      if (!d || !s) return;
      const r = s.getBoundingClientRect(), edge = 48;
      const v = d.y < r.top + edge ? -(r.top + edge - d.y) : d.y > r.bottom - edge ? d.y - (r.bottom - edge) : 0;
      if (!v) return;
      const before = s.scrollTop;
      s.scrollTop += Math.max(-24, Math.min(24, v / 2));
      if (s.scrollTop !== before) { reorder(); show(); }
      raf = requestAnimationFrame(autoScroll);
    };
    const move = (e: PointerEvent) => {
      const pr = modPress.current;
      const far = !pr || Math.hypot(e.clientX - pr.x, e.clientY - pr.y) > LONG_PRESS_SLOP;
      if (pr?.timer && far) { window.clearTimeout(pr.timer); pr.timer = 0; }
      if (!d) {
        if (!far) return;
        const el = rack.current?.querySelector<HTMLElement>(`[data-mod="${moving}"]`);
        if (!el) return;
        const r = el.getBoundingClientRect(), x0 = pr?.x ?? e.clientX, y0 = pr?.y ?? e.clientY;
        const order = patchRef.current.modules.map(m => m.id), sel = selectedRef.current;
        const ids = sel.length > 1 && sel.includes(moving) ? order.filter(id => sel.includes(id)) : [moving];
        // Side by side in rack order, as they will land (modules in a rack row touch, with no gap)
        const widths = ids.map(id => rack.current?.querySelector(`[data-mod="${id}"]`)?.getBoundingClientRect().width ?? 0);
        const at = (i: number) => widths.slice(0, i).reduce((a, w) => a + w, 0);
        const offs = ids.map((_, i) => at(i) - at(ids.indexOf(moving)));
        d = { ids, offs, order, x: e.clientX, y: e.clientY, gx: x0 - r.left, gy: y0 - r.top };
      }
      d.x = e.clientX; d.y = e.clientY;
      reorder();
      show();
      if (!raf) raf = requestAnimationFrame(autoScroll);
    };
    const end = (e: PointerEvent | null) => {
      const pr = modPress.current;
      modPress.current = null;
      if (pr) window.clearTimeout(pr.timer);
      if (!d && pr && e) {
        // A click on the name selects the module; with Shift, Ctrl or ⌘ it is added to or taken from the selection
        const mid = pr.mid;
        setSelected(s => (pr.add ? (s.includes(mid) ? s.filter(x => x !== mid) : [...s, mid]) : [mid]));
      } else if (d && e) {
        const order = d.order;
        change(p => {
          const byId = new Map(p.modules.map(m => [m.id, m]));
          const mods = order.map(id => byId.get(id)!).filter(Boolean);
          if (mods.length !== p.modules.length || mods.every((m, i) => m === p.modules[i])) return p; // unchanged
          return { ...p, modules: mods };
        });
      }
      d = null;
      setModDrag(null);
      setMoving(null);
    };
    const up = (e: PointerEvent) => end(e);
    const cancel = () => end(null);
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && d) { e.stopPropagation(); cancel(); } };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', cancel);
    addEventListener('keydown', esc, true);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); removeEventListener('keydown', esc, true);
      setModDrag(null);
    };
  }, [moving, change, patchRef, selectedRef, rack, scroller]);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input,textarea,select,[role=dialog],.modmenu')) return;
      const k = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey)) {
        if (k === 'escape' && learnRef.current) { setLearn(null); flash('MIDI learn cancelled.'); }
        else if (k === 'escape' && selectedRef.current.length) setSelected([]);
        else if (k === 'escape' && !hereRef.current.isRoot) leaveTo(hereRef.current.depth - 1);
        else if ((k === 'delete' || k === 'backspace') && sel().length) { e.preventDefault(); removeMods(sel()); }
        return;
      }
      if (e.altKey) return;
      // Leave Ctrl+C alone while text is selected, so text can still be copied
      const textSelected = !!getSelection()?.toString();
      if (k === 's') { e.preventDefault(); quickSave(); }
      else if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
      else if (k === 'c' && !textSelected && sel().length) { e.preventDefault(); copyMods(sel()); }
      else if (k === 'v') { e.preventDefault(); const s = sel(); pasteMods(s.length ? s[s.length - 1] : null, e.shiftKey); }
      else if (k === 'd' && sel().length) { e.preventDefault(); duplicateMods(sel(), e.shiftKey); }
      else if (k === 'e' && sel().length) { e.preventDefault(); toggleBypass(sel()); }
      else if (k === 'g' && sel().length) { e.preventDefault(); if (e.shiftKey) ungroupMods(sel()); else groupMods(sel()); }
      else if (k === 'a' && !textSelected) { e.preventDefault(); setSelected(patchRef.current.modules.map(m => m.id)); }
    };
    addEventListener('keydown', kd);
    return () => removeEventListener('keydown', kd);
  }, [undo, redo, quickSave, sel, copyMods, pasteMods, duplicateMods, removeMods, toggleBypass, groupMods, ungroupMods, selectedRef, patchRef, learnRef, flash, hereRef, leaveTo]);

  const rectSel = useRectSelect({ rack, scroller, selected: getSelected, setSelected, touchLock, touchDrag });

  /** How many of each module type the rack holds, for the Add module menu's badges. */
  const rackCounts = useCallback(() => {
    const n = new Map<ModType, number>();
    for (const m of patchRef.current.modules) n.set(m.type, (n.get(m.type) ?? 0) + 1);
    return n;
  }, [patchRef]);

  /** Channels per jack, for drawing polyphonic cables. */
  const polyCables = useMemo((): PolyLayout => {
    if (!hasSubs(root)) return polyLayout(patch);
    // With sub-patches, channels are worked out on the whole patch as played; a sub-patch jack takes
    // the width of the inner jack behind it, and inside a sub-patch ids get its prefix
    const flat = polyLayout(flatten(root)), pre = here.prefix;
    const at = (m: string, p: string, out: boolean, f: (m: string, p: string) => number) => { const e = flatJack(patch, m, p, out); return e ? f(pre + e.m, e.p) : 1; };
    return {
      voices: id => flat.voices(pre + id),
      outChannels: (m, p) => at(m, p, true, flat.outChannels),
      inChannels: (m, p) => at(m, p, false, flat.inChannels),
    };
  }, [patch, root, here]);
  /** Live signal strength at a jack, for its tooltip. */
  const jackVolts = useCallback((m: string, p: string, out: boolean) => {
    const pt = patchRef.current, flat = flatten(rootRef.current);
    // A sub-patch's jack reads the inner jack behind it; inside a sub-patch, ids get its prefix
    const inner = flatJack(pt, m, p, out);
    const fe = inner && { m: hereRef.current.prefix + inner.m, p: inner.p };
    // A bypassed module's jacks have no cables in the engine: show the signal that passes through them
    const v = !fe ? null : flat.modules.find(x => x.id === fe.m)?.bypass
      ? (src => src && engine.volts(src.m, src.p, true))(bypassedSignal(flat, fe.m, fe.p, out))
      : engine.volts(fe.m, fe.p, out);
    // A plugged jack whose cable bypass took out of the sound reads silent, not unplugged
    return v ?? (pt.cables.some(c => (out ? c.from : c.to).m === m && (out ? c.from : c.to).p === p) ? 0 : null);
  }, [engine, patchRef, rootRef, hereRef]);

  /** The modules in the order shown: while one is dragged, the order it would land in. */
  const shownModules = (() => {
    if (!modDrag) return patch.modules;
    const byId = new Map(patch.modules.map(m => [m.id, m]));
    const inOrder = modDrag.order.flatMap(id => byId.get(id) ?? []);
    return [...inOrder, ...patch.modules.filter(m => !modDrag.order.includes(m.id))];
  })();

  const menuMod = modMenu ? patch.modules.find(m => m.id === modMenu.mid) : undefined;
  const menuCable = cableMenu ? patch.cables.find(c => c.id === cableMenu.id) : undefined;
  /** What the open menu acts on: the selection if the module is part of it, else the module alone. */
  const menuIds = !menuMod ? [] : selected.includes(menuMod.id) ? patch.modules.filter(m => selected.includes(m.id)).map(m => m.id) : [menuMod.id];

  /** The menu entries for a module, or for the selection it is part of. */
  const modMenuItems = (ids: string[]): ModMenuItem[] => {
    const n = ids.length > 1 ? ` ${ids.length} modules` : '';
    const hasClip = !!readClip();
    const subs = patch.modules.filter(m => ids.includes(m.id) && m.sub);
    // Presets are for one module at a time
    const presets = ids.length === 1 && patch.modules.some(m => m.id === ids[0] && hasPresets(m));
    return [
      { act: 'copy', label: `Copy${n}`, keys: 'Ctrl+C' },
      { act: 'dup', label: `Duplicate${n}`, keys: 'Ctrl+D' },
      { act: 'dupc', label: `Duplicate${n} with cables`, keys: 'Ctrl+Shift+D' },
      { act: 'paste', label: 'Paste after this', keys: 'Ctrl+V', disabled: !hasClip, sep: true },
      { act: 'pastec', label: 'Paste after this with cables', keys: 'Ctrl+Shift+V', disabled: !hasClip },
      { act: 'bypass', label: ids.every(id => patch.modules.find(m => m.id === id)?.bypass) ? `Stop bypassing${n}` : `Bypass${n}`, keys: 'Ctrl+E', sep: true },
      { act: 'group', label: `Make sub-patch${n ? ' of' + n : ''}`, keys: 'Ctrl+G', sep: true },
      ...(subs.length ? [
        ...(subs.length === 1 ? [{ act: 'opensub', label: 'Open sub-patch', keys: 'Double-click' }, { act: 'editsub', label: 'Jacks and knobs…' }] : []),
        { act: 'ungroup', label: subs.length > 1 ? `Ungroup ${subs.length} sub-patches` : 'Ungroup', keys: 'Ctrl+Shift+G' },
        ...(subs.length === 1 ? [{ act: 'savesub', label: 'Save to My sub-patches' }] : []),
        ...(subs.length === 1 && isSavedSub(subs[0].sub!.name) ? [{ act: 'forgetsub', label: 'Remove from My sub-patches' }] : []),
      ] : []),
      ...(presets ? [{ act: 'presets', label: 'Presets…', sep: true }] : []),
      { act: 'init', label: `Initialize${n}`, sep: !presets },
      { act: 'rand', label: `Randomize${n}` },
      { act: 'all', label: 'Select all modules', keys: 'Ctrl+A', sep: true },
      { act: 'remove', label: `Remove${n || ' module'}`, keys: 'Del' },
    ];
  };
  /** Runs a module menu entry on the given modules. */
  const runModMenu = useCallback((act: string, ids: string[]) => {
    const last = ids[ids.length - 1];
    if (act === 'copy') { setSelected(ids); copyMods(ids); }
    else if (act === 'dup' || act === 'dupc') duplicateMods(ids, act === 'dupc');
    else if (act === 'paste' || act === 'pastec') pasteMods(last, act === 'pastec');
    else if (act === 'all') setSelected(patchRef.current.modules.map(m => m.id));
    else if (act === 'init' || act === 'rand') setKnobs(ids, act === 'rand');
    else if (act === 'presets') setPresetFor(ids[0]);
    else if (act === 'remove') removeMods(ids);
    else if (act === 'bypass') toggleBypass(ids);
    else if (act === 'group') groupMods(ids);
    else if (act === 'ungroup') ungroupMods(ids);
    else if (act === 'editsub') setSubEdit({ id: ids[0], isNew: false, at: hereRef.current });
    else if (act === 'opensub') openSub(ids[0]);
    else if (act === 'savesub' || act === 'forgetsub') {
      const m = patchRef.current.modules.find(x => x.id === ids[0]);
      if (!m?.sub) return;
      if (act === 'forgetsub') { deleteSub(m.sub.name); flash(`Removed “${m.sub.name}” from My sub-patches.`); }
      else flash(saveSub(m) ? `Saved “${m.sub.name}” in My sub-patches: it is now in the Add module menu.` : 'This browser would not let the page store data.');
    }
  }, [copyMods, duplicateMods, pasteMods, removeMods, patchRef, setKnobs, toggleBypass, groupMods, ungroupMods, flash, hereRef, openSub]);

  const steps = [
    { t: 'Generate the tone', d: 'Patch VCO Saw (or Sqr) into the VCF In. The filter will sculpt the raw, bright waveform.', ok: has(root, 'vco', ['saw', 'sqr'], 'vcf', 'in') },
    { t: 'Control the volume', d: 'Patch VCF LPF into VCA In, then VCA Out into AUDIO L.', ok: has(root, 'vcf', ['lpf'], 'vca', 'in') && (has(root, 'vca', ['out'], 'audio', 'l') || has(root, 'vca', ['out'], 'audio', 'r')) },
    { t: 'Trigger the envelope', d: 'Patch the Gate output of KEYS (or SEQ-8) into ADSR Gate. Also patch KEYS V/Oct into VCO V/Oct so the keys set the pitch.', ok: has(root, 'keys', ['gate'], 'adsr', 'gate') || has(root, 'seq', ['gate'], 'adsr', 'gate') },
    { t: 'Shape attack, sustain and release', d: 'Patch ADSR Env into VCA CV. The four ADSR knobs now shape how each note fades in, holds and fades out.', ok: has(root, 'adsr', ['env'], 'vca', 'cv') },
    {
      t: 'Automate the treble', d: 'Drag a second cable from ADSR Env into the VCF Cut input, then turn up the small VCF Cut CV knob so the envelope sweeps the filter open with every note.',
      ok: has(root, 'adsr', ['env'], 'vcf', 'cutoff', (c, flat) => (flat.modules.find(m => m.id === c.to.m)?.params.cv ?? 0) > 0.05),
    },
  ];
  const done = steps.filter(s => s.ok).length;

  return (
    <div className="app">
      <Defs />
      <header className="top">
        <h1 title="Noise Kitchen: a modular synth to experiment with"><Logo /></h1>
        <div className="tools">
          <span className="tgroup">
            <button className="icon" onClick={undo} disabled={!history.canUndo} aria-label="Undo" title="Undo (Ctrl+Z)">↶</button>
            <button className="icon" onClick={redo} disabled={!history.canRedo} aria-label="Redo" title="Redo (Ctrl+Y)">↷</button>
          </span>
          <InstrumentMenu name={name} onLoad={load} onAction={menuAction} inRack={rackCounts} />
          <AddModuleMenu onLibraries={() => setSubLibsOpen(true)} onAdd={t => change(p => ({ ...p, modules: [...p.modules, makeModule(t)] }))} inRack={rackCounts}
            onAddSub={m => { change(p => ({ ...p, modules: [...p.modules, m] })); reveal([m.id]); flash(`Added the sub-patch “${m.sub?.name}”.`); }} />
          <span className="tspacer" />
          {settings.showCpu && <LoadMeter patch={root} sampleRate={engine.ctx.sampleRate} onReveal={revealOne} />}
          <ZoomControl zoom={zoom} zoomTo={zoomTo} />
          <div className="op">
            <button className={'cabtoggle' + (settings.showCables ? ' on' : '')} aria-pressed={settings.showCables} onClick={() => setSettings({ showCables: !settings.showCables })}
              title={!settings.showCables ? 'Show the cables' : 'Hide the cables, to see and reach the panels; the plugs stay, so you still see what is patched'}><i className="swled" />Cables</button>
            <input type="range" aria-label="Cable opacity" title="Cable opacity" min={CABLE_OPACITY.min} max={CABLE_OPACITY.max} step={CABLE_OPACITY.step}
              value={settings.cableOpacity} disabled={!settings.showCables} onChange={e => setSettings({ cableOpacity: +e.target.value })} />
          </div>
          <button className={'power pause' + (audioOn ? ' on' : '')}
            title={audioOn ? 'Pause all sound: the rack stops computing until you resume'
              : audioOff ? 'Resume sound' : 'The browser is holding sound until you click: resume it'}
            onClick={() => { engine.setOn(!audioOn); setSettings({ paused: audioOn }); }}>
            <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
              {audioOn ? <path d="M2 1.5h2v7H2zM6 1.5h2v7H6z" /> : <path d="M2.5 1.2 8.8 5 2.5 8.8z" />}
            </svg>
            {audioOn ? 'Pause' : 'Resume'}
          </button>
          <button className="icon cog" aria-label="Settings" title="Settings: live displays, guide, CPU meter, tooltips, cables, and About" onClick={() => setSettingsOpen(true)}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M19.4 13a7.7 7.7 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3.3h-4l-.4 2.6a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.7 7.7 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)" /></svg>
          </button>
        </div>
      </header>
      <div className={'main' + (guideOpen ? '' : ' noguide')}>
        <div className="scroller" ref={scroller} onPointerDown={rectSel.onPointerDown}>
          {!here.isRoot && <SubNav names={here.names(root)} onGo={leaveTo}
            onEdit={() => setSubEdit({ id: here.last!, isNew: false, at: here.parent() })} />}
          <div className={'zoombox' + (zoom !== 1 ? ' zoomed' : '')} ref={box}>
          <div className={'rack' + (moving ? ' reorder' : '') + (zoom !== 1 ? ' zoomed' : '')} ref={rack}
            style={zoom !== 1 ? { '--z': zoom } as React.CSSProperties : undefined}
>
            {rectSel.box && <div className="selbox" style={{ left: rectSel.box.x, top: rectSel.box.y, width: rectSel.box.w, height: rectSel.box.h }} />}
            {shownModules.map(m => <Panel key={m.id} mod={m} a={actions} dragDir={drag ? (drag.fixedOut ? 'o' : 'i') : null}
              selected={selected.includes(m.id)} lift={modDrag?.lifts[m.id] ?? null} learn={learn?.m === m.id && learn.at.equals(here) ? learn.p : null}
              ports={view.boundary.get(m.id)} />)}
            <Cables rack={rack} jacks={jacks} cables={patch.cables} poly={polyCables} drag={drag}
              onCableMenu={(x, y, id) => setCableMenu({ x, y, id })}
              onCableCycle={id => change(p => recolorCable(p, id, nextCableColor(p.cables.find(c => c.id === id)?.color ?? '', getSettings().cablePalette)))}
              onDelete={id => change(p => ({ ...p, cables: p.cables.filter(c => c.id !== id) }))}
              onJackDown={(e, j) => actions.jackDown(e, j.dataset.m!, j.dataset.p!, j.dataset.dir === 'o')}
              onCableTap={(e, id) => { if (isDoubleTap('cable:' + id, e)) removeCable(id); }} />
          </div>
          </div>
        </div>
        {guideOpen && <aside className="guide" id="guide" aria-label="Patching guide">
          <button className="close guide-close" aria-label="Hide guide" title="Hide the guide (Settings, the cog in the toolbar, brings it back)" onClick={() => showGuide(false)}>×</button>
          <h2>Patch a classic subtractive voice</h2>
          <p className="lead">Play with your computer keyboard (A to ' , sharps on W E T Y U O P) or click the KEYS module, and turn knobs while notes ring.{flatten(root).modules.some(m => m.type === 'seq') && ' Press Run on SEQ-8 to let it play by itself.'}</p>
          <div className="meter" aria-label={`${done} of 5 steps patched`}><span style={{ width: `${done * 20}%` }} /></div>
          <ol>
            {steps.map((s, i) => (
              <li key={i} className={s.ok ? 'ok' : ''}>
                <b>{s.t}</b>
                <span>{s.d}</span>
              </li>
            ))}
          </ol>
          <h3>Patching</h3>
          <ul className="tips">
            <li>Drag from an empty jack to another to patch a cable. Outputs sit on dark plates.</li>
            <li>Drag a plugged jack to move that end of its newest cable to another jack; the other end stays put. Let go anywhere else, or press Esc, and the end snaps back to where it was.</li>
            <li>Ctrl or ⌘ drag from a plugged jack to add another cable there; on a touch screen, hold your finger on the jack for half a second, until it pulses, then drag. Every jack can take several cables: an output feeds them all, and an input adds up what arrives (a gate input opens while any of its gates is high).</li>
            <li>Click a cable to give it the next colour, or right-click it (or hold a finger on it) to pick one. Click Cables in the toolbar to hide every cable but its plugs, and again to bring them back.</li>
            <li>Right-click a jack to unplug it, or double-click a cable. On a touch screen, double-tap a plugged jack to pull out its newest cable, or double-tap a cable to remove it. Undo brings it back.</li>
            <li>Drag knobs up and down, Shift for fine, double-click to reset. The mouse wheel works too.</li>
            <li>Right-click a knob, press Enter on it, or hold a finger on it, to type an exact value such as 440, 1.2 kHz or 250 ms. The same box resets the knob and has MIDI learn: press it, then move a knob or slider on your MIDI controller to play that knob from it. A small badge shows the controller number.</li>
            <li>Thick cables are polyphonic: they carry several voices at once. Patch KEYS or MIDI-CV P V/O and P Gate into a VCO and an ADSR, and those modules, and the VCF, VCA, FOLD, RING, SLEW and QUANT after them, play every voice. A thin cable into them reaches all voices; a thick one into any other module is summed.</li>
            <li>+ Add module has a search box: type a module’s name, or what you want it to do, such as “reverb”, “drum” or “echo”, and press Enter to add the first match.</li>
            <li>Drag a module by its name to move it in the rack: it follows the pointer, and the others make room where it will land. Esc puts it back. Click the name to select the module; Shift-click adds more. Drag a rectangle across the empty rack to select every module it touches (on a touch screen, rest a finger on the empty rack first). Dragging a selected module carries the whole selection.</li>
            <li>Hover over a jack to see the signal on it right now, in volts (on a touch screen, tap the jack; the next touch closes it). Modules of one family share a colour: reds make sound, blues filter and shape it, purples modulate, greens are effects.</li>
            <li>Ctrl+E bypasses the selected modules, or the module menu does: effects and filters let their input pass straight through, other modules go silent. The CPU meter in the toolbar shows how heavy the rack is; click it for the heaviest modules.</li>
            <li>Copy selected modules with Ctrl+C and paste them after the selection with Ctrl+V; Ctrl+D duplicates them. Add Shift to bring their input cables along: the copies then listen to the same sources. Cables between copied modules always come along. Delete removes the selection.</li>
            <li>Right-click a module name, or hold a finger on it, for a menu that does the same, and also Initialize (every knob back to its default) and Randomize (new random settings; undo if you don’t like them).</li>
            <li>Zoom the rack from 25% to 200% with the − and + buttons, Ctrl or ⌘ with the mouse wheel, or a two-finger pinch on a touch screen. Click the percentage to go back to 100%.</li>
            <li>Undo with Ctrl+Z (up to 200 steps) and redo with Ctrl+Y, or use the buttons. A whole knob turn or cable move is one step.</li>
          </ul>
        </aside>}
      </div>
      {helpType && <ModuleHelp type={helpType} onClose={closeHelp} />}
      {(learn || hasMidiMaps(root)) && <MidiMapper patchRef={rootRef} learn={learn} onLearned={learned} onMove={midiMove} />}
      {cableMenu && menuCable && <CableMenu x={cableMenu.x} y={cableMenu.y} cable={menuCable} title={cableTitle(patch, menuCable)} onClose={closeCableMenu}
        onColor={col => change(p => recolorCable(p, cableMenu.id, col))} onRemove={() => removeCable(cableMenu.id)} />}
      {menuMod && (
        <ModuleMenu x={modMenu!.x} y={modMenu!.y} color={menuIds.length > 1 ? undefined : defOf(menuMod).color}
          purpose={menuIds.length > 1 ? undefined : specOf(menuMod).doc.purpose} onClose={closeModMenu} items={modMenuItems(menuIds)} onPick={act => runModMenu(act, menuIds)}
          title={menuIds.length > 1 ? `${menuIds.length} selected modules` : menuMod.sub ? `${menuMod.sub.name} · sub-patch` : defOf(menuMod).full} />
      )}
      {subLibsOpen && <LibrariesDialog ctx={engine.ctx} onChanged={libraryChanged} onClose={closeSubLibs} />}
      {settingsOpen && <SettingsDialog onClose={closeSettings} delay={engine.outputDelay} sampleRate={engine.ctx.sampleRate} />}
      {subEdit && (m => m?.sub && <SubEditor key={subEdit.id} mod={m} isNew={subEdit.isNew} onClose={closeSubEdit}
        onChange={changeSub} onCancel={cancelSub} />)(subEdit.at.in(root)?.modules.find(m => m.id === subEdit.id))}
      {presetFor && (m => m && <PresetDialog mod={m} title={m.type === 'script' ? 'SCRIPT' : defOf(m).name} onClose={closePresets}
        onLoad={pr => change(p => applyPreset(p, m.id, pr.state))} />)(patch.modules.find(m => m.id === presetFor))}
      {dialog === 'share' && <ShareDialog name={name} patch={root} onClose={closeDialog} />}
      {dialog === 'export' && <ExportDialog patch={root} sampleRate={engine.ctx.sampleRate} onClose={closeDialog} />}
      {libOpen && <InstrumentDialog ctx={engine.ctx} name={name} patch={root} onInfo={editInfo} onLoad={load} onClose={closeLib}
        onShare={() => { closeLib(); setDialog('share'); }} onExportAudio={() => { closeLib(); setDialog('export'); }} />}
      <Tooltip volts={jackVolts} taps={JACK_TAPS} />
      {msg && <div className="toast" role="status">{msg}</div>}
    </div>
  );
}
