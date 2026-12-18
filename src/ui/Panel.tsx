// The frame every module shares: faceplate, screws, header buttons. The body comes from the module's spec.
import { memo } from 'react';
import type { ModuleState } from '../core/types';
import { getSpec } from '../modules';
import { Actions, PanelContext } from './context';

/** Width of one rack unit (HP) in pixels. */
const HP_PX = 15;

/** A module in the rack. dragDir: the kind of jack a dragged cable needs; moving: the module is being moved. */
/** drop: the module being moved would land before or after this one. */
export const Panel = memo(function Panel({ mod, a, dragDir, moving, selected, drop }: { mod: ModuleState; a: Actions; dragDir: 'i' | 'o' | null; moving: boolean; selected: boolean; drop: 'before' | 'after' | null }) {
  const spec = getSpec(mod.type), { def, doc, Panel: Body } = spec;
  const stop = (e: React.PointerEvent) => e.stopPropagation();
  return (
    <PanelContext.Provider value={{ mod, spec, a, dragDir }}>
      <section className={'mod' + (moving ? ' moving' : '') + (selected ? ' sel' : '') + (drop ? ' drop-' + drop : '')} data-mod={mod.id} style={{ width: def.hp * HP_PX, '--acc': def.color } as React.CSSProperties} aria-label={def.full}>
        <i className="screw tl" /><i className="screw bl" /><i className="screw br" />
        <header className="mod-head" onPointerDown={e => a.modDown(e, mod.id)}
          onContextMenu={e => { e.preventDefault(); a.modMenu(e.clientX, e.clientY, mod.id); }}>
          <h3 data-tip="Drag the name to move the module. Click it to select the module (Shift-click for more), right-click it, or hold a finger on it, to copy, paste or duplicate." data-tip-title={def.full}>{def.name}</h3>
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
