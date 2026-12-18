// Scenes: snapshots of knob settings kept by a SCENES module, and morphing between two of them.
// A scene holds the knob values of every module on the SCENES module's own level of the patch (the
// rack, or the inside of the sub-patch it sits in); the knobs shown on a sub-patch count as that
// sub-patch's knobs. Morphing glides continuous knobs in knob travel, so exponential knobs such as
// cutoff sweep evenly, while switches and stepped knobs change at the halfway point.
import { fromNorm, isToggle, toNorm } from './params';
import { defOf, isSub, withKnobs } from './subpatch';
import { SCENE_SLOTS, type Scene } from './sceneData';
import type { ModuleState, ParamDef, Patch } from './types';

/** The SCENES module's own knobs: the two scenes to morph between and how far, from A (0) to B (1). */
export const SCENE_KNOBS = ['a', 'b', 'morph'] as const;

/** Whether a module is a SCENES module. */
export const isScenes = (m: ModuleState) => m.type === 'scenes';

/**
 * Whether scenes store a knob. Left out: knobs that Randomize also protects, such as output volume, so a
 * scene never makes things suddenly loud; and every module's Run switch, so a scene never stops the music.
 */
export const sceneable = (pd: ParamDef) => !pd.norand && pd.id !== 'run';

/** The scenes of a SCENES module, always SCENE_SLOTS long; an empty slot is null. */
export function slotsOf(m: ModuleState): (Scene | null)[] {
  return Array.from({ length: SCENE_SLOTS }, (_, i) => m.scenes?.[i] ?? null);
}

/** The knob settings a scene would store now: every sceneable knob of every module but SCENES modules. */
export function captureScene(p: Patch): Scene {
  const scene: Scene = {};
  for (const m of p.modules) {
    if (isScenes(m)) continue;
    const knobs = Object.fromEntries(defOf(m).params.filter(sceneable).filter(pd => pd.id in m.params).map(pd => [pd.id, m.params[pd.id]]));
    if (Object.keys(knobs).length) scene[m.id] = knobs;
  }
  return scene;
}

/** A copy of p with SCENES module mid changed by fn; p itself if there is no such module. */
function withScenesModule(p: Patch, mid: string, fn: (m: ModuleState) => ModuleState): Patch {
  const m = p.modules.find(x => x.id === mid);
  if (!m || !isScenes(m)) return p;
  return { ...p, modules: p.modules.map(x => (x === m ? fn(m) : x)) };
}

/** Writes a slot list back, trimming trailing empty slots so stored patches stay small. */
function setSlots(m: ModuleState, slots: (Scene | null)[]): ModuleState {
  const last = slots.map(s => !!s).lastIndexOf(true);
  const { scenes: _old, ...rest } = m;
  return last < 0 ? rest : { ...rest, scenes: slots.slice(0, last + 1) };
}

/** Stores the knobs of SCENES module mid's level as scene `slot` (1-based). */
export function storeScene(p: Patch, mid: string, slot: number): Patch {
  const scene = captureScene(p);
  return withScenesModule(p, mid, m => setSlots(m, slotsOf(m).map((s, i) => (i === slot - 1 ? scene : s))));
}

/** Empties scene `slot` (1-based) of SCENES module mid. */
export function clearScene(p: Patch, mid: string, slot: number): Patch {
  return withScenesModule(p, mid, m => setSlots(m, slotsOf(m).map((s, i) => (i === slot - 1 ? null : s))));
}

/** One knob's value part way (t, 0–1) from a to b: gliding for continuous knobs, switching halfway for stepped ones. */
export function between(pd: ParamDef, a: number, b: number, t: number): number {
  if (a === b || t <= 0) return a;
  if (t >= 1) return b;
  if (isToggle(pd) || pd.step) return t < 0.5 ? a : b;
  return fromNorm(pd, toNorm(pd, a) + (toNorm(pd, b) - toNorm(pd, a)) * t);
}

/**
 * Sets the knobs on SCENES module mid's level to where its Morph knob puts them between scenes A and B.
 * Knobs that only one of the two scenes stored take that scene's value; knobs neither stored, and
 * modules that are gone, are left as they are. With both scenes empty nothing changes. Modules whose
 * knobs do not change stay the same objects.
 */
export function morphScenes(p: Patch, mid: string): Patch {
  const sm = p.modules.find(x => x.id === mid);
  if (!sm || !isScenes(sm)) return p;
  const slots = slotsOf(sm);
  const A = slots[Math.round(sm.params.a) - 1] ?? null, B = slots[Math.round(sm.params.b) - 1] ?? null;
  if (!A && !B) return p;
  const t = sm.params.morph ?? 0;
  let changed = false;
  const modules = p.modules.map(m => {
    const va = A?.[m.id], vb = B?.[m.id];
    if (isScenes(m) || (!va && !vb)) return m;
    let params: Record<string, number> | null = null;
    for (const pd of defOf(m).params) {
      if (!sceneable(pd)) continue;
      const a = va?.[pd.id] ?? vb?.[pd.id], b = vb?.[pd.id] ?? a;
      if (a === undefined || b === undefined) continue;
      const v = between(pd, a, b, t);
      if (v !== m.params[pd.id]) (params ??= { ...m.params })[pd.id] = v;
    }
    if (!params) return m;
    changed = true;
    return { ...m, params };
  });
  return changed ? { ...p, modules } : p;
}

const isSceneKnob = (k: string) => (SCENE_KNOBS as readonly string[]).includes(k);

/**
 * Sets knob k of module mid to v. When it is one of a SCENES module's own knobs (A, B or Morph), the
 * knobs of its level follow at once; so they do when it is a sub-patch knob showing such a knob of a
 * SCENES module inside. Every knob change in the rack and from MIDI goes through here.
 */
export function setKnob(p: Patch, mid: string, k: string, v: number): Patch {
  const m = p.modules.find(x => x.id === mid);
  if (!m) return p;
  const next = isSub(m) ? subKnobTurned(m, k, v) : { ...m, params: { ...m.params, [k]: v } };
  const turned = { ...p, modules: p.modules.map(x => (x === m ? next : x)) };
  return isScenes(m) && isSceneKnob(k) ? morphScenes(turned, mid) : turned;
}

/**
 * Sub-patch m with its knob k set to v. If that knob shows A, B or Morph of a SCENES module inside, the
 * scene is applied inside, and the sub-patch's other knobs take the values it gave their inner knobs
 * (otherwise their own values, which override the inner ones, would undo the morph).
 */
function subKnobTurned(m: ModuleState & { sub: NonNullable<ModuleState['sub']> }, k: string, v: number): ModuleState {
  const turned = { ...m, params: { ...m.params, [k]: v } };
  const knob = m.sub.knobs.find(x => x.id === k);
  const target = knob && m.sub.patch.modules.find(x => x.id === knob.m);
  if (!knob || !target || !isScenes(target) || !isSceneKnob(knob.p)) return turned;
  const inner = setKnob(withKnobs(turned), knob.m, knob.p, v);
  const params = { ...turned.params };
  for (const x of m.sub.knobs) {
    const iv = inner.modules.find(im => im.id === x.m)?.params[x.p];
    if (iv !== undefined) params[x.id] = iv;
  }
  return { ...turned, params, sub: { ...m.sub, patch: inner } };
}

/** Recalls scene `slot` (1-based) exactly: it becomes scene A, with Morph at 0. B is kept, ready to morph towards. */
export function recallScene(p: Patch, mid: string, slot: number): Patch {
  const m = p.modules.find(x => x.id === mid);
  if (!m || !isScenes(m) || !slotsOf(m)[slot - 1]) return p;
  return morphScenes(withScenesModule(p, mid, x => ({ ...x, params: { ...x.params, a: slot, morph: 0 } })), mid);
}
