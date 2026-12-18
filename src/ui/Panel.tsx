// The frame every module shares: faceplate, screws, header buttons. The body comes from the module's spec.
import { memo, useLayoutEffect, useRef } from 'react';
import type { ModuleState } from '../core/types';
import { passesThrough } from '../core/bypass';
import { groupOf } from '../core/moduleGroups';
import { specOf } from '../core/subpatch';
import { Actions, PanelContext } from './context';

/** Width of one rack unit (HP) in pixels. */
const HP_PX = 15;

/** Where a dragged module is held: the pointer, and the grab point on the module, in screen pixels. */
export interface Lift { x: number; y: number; gx: number; gy: number }

/** A module in the rack. lift: it is being dragged, and is drawn under the pointer, lifted out of its slot. */
export const Panel = memo(function Panel({ mod, a, dragDir, selected, lift, learn, ports }: {
  mod: ModuleState; a: Actions; dragDir: 'i' | 'o' | null; selected: boolean; lift: Lift | null; learn: string | null;
  /** Inside a sub-patch: which of its jacks are the sub-patch's own (see PanelCtx). */
  ports?: Record<string, string>;
}) {
  const spec = specOf(mod), { def, doc, Panel: Body } = spec;
  const el = useRef<HTMLElement>(null);
  // Draw a dragged module at the pointer, offset from its slot in the rack, which stays empty to show
  // where it will land. Done before the cables are measured, so its cables follow it.
  useLayoutEffect(() => {
    const s = el.current;
    if (!s) return;
    s.style.transform = '';
    if (!lift) return;
    const r = s.getBoundingClientRect(), z = r.width / s.offsetWidth || 1; // the rack's zoom
    s.style.transform = `translate(${(lift.x - lift.gx - r.left) / z}px, ${(lift.y - lift.gy - r.top) / z}px)`;
  }, [lift]);
  const stop = (e: React.PointerEvent) => e.stopPropagation();
  return (
    <PanelContext.Provider value={{ mod, spec, a, dragDir, learn, ports }}>
      <section ref={el} className={'mod' + (lift ? ' lifted' : '') + (selected ? ' sel' : '') + (mod.bypass ? ' bypassed' : '')} data-mod={mod.id} style={{ width: def.hp * HP_PX, '--acc': def.color } as React.CSSProperties} aria-label={def.full}>
        <i className="screw tl" /><i className="screw bl" /><i className="screw br" />
        <header className="mod-head" onPointerDown={e => a.modDown(e, mod.id)} onDoubleClick={mod.sub ? () => a.openSub(mod.id) : undefined}
          onContextMenu={e => { e.preventDefault(); a.modMenu(e.clientX, e.clientY, mod.id); }}>
          {mod.bypass && <span className="byp-tag" data-tip={passesThrough(mod.type) ? 'Its input passes straight through, as if the module were not there. Ctrl+E, or Bypass in its menu, brings it back.' : 'It is silent. Ctrl+E, or Bypass in its menu, brings it back.'} data-tip-title="Bypassed">BYP</span>}
          <h3 data-tip="Drag the name to move the module. Click it to select the module (Shift-click for more), right-click it, or hold a finger on it, to copy, paste or duplicate." data-tip-title={`${def.full} · ${groupOf(def.type).label}`}>{def.name}</h3>
          <button className="help-btn" aria-label={`${def.name} documentation`} data-tip={doc.about} data-tip-title={`${def.name} · click for the full guide`}
            onPointerDown={stop} onClick={() => a.help(mod.type)}>?</button>
          <button className="x" aria-label={`Remove ${def.name}`} data-tip="Removes this module and every cable patched to it. Undo brings it back." data-tip-title={`Remove ${def.name}`}
            onPointerDown={stop} onClick={() => a.remove(mod.id)}>×</button>
        </header>
        <div className="mod-sub">{def.full}</div>
        <div className="body"><Body /></div>
      </section>
    </PanelContext.Provider>
  );
});
