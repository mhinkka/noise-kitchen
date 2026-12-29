// The frame every module shares: faceplate, screws, header buttons. The body is the panel of its type (ui/panels/).
import { HelpButton } from './helpButton';
import { memo } from 'react';
import type { ModuleState } from '../core/types';
import type { Feed } from '../core/songFeeds';
import { passesThrough } from '../core/bypass';
import { groupOf } from '../core/moduleGroups';
import { specOf } from '../core/subpatch';
import { Actions, PanelContext } from './context';
import { useLift, type Lift } from './lift';
import { useModuleColors } from './moduleColors';
import { FeedBadge } from './songFeed';
import { panelOf } from './panels';
import { HP_PX } from './rackUnit';

/** A module in the rack. lift: it is being dragged, and is drawn under the pointer, lifted out of its slot. */
export const Panel = memo(function Panel({ mod, a, dragDir, selected, lift, learn, ports, was, feeds, wide }: {
  mod: ModuleState; a: Actions; dragDir: 'i' | 'o' | null; selected: boolean; lift: Lift | null; learn: string | null;
  /** Inside a sub-patch: which of its jacks are the sub-patch's own (see PanelCtx). */
  ports?: Record<string, string>;
  /** The module as it was in the original instrument (see PanelCtx). */
  was?: ModuleState;
  /** What it gets from its track and the song without a cable (see PanelCtx). */
  feeds?: readonly Feed[];
  /** Its jacks that carry several channels now. */
  wide?: string;
}) {
  const spec = specOf(mod), { def, doc } = spec, Body = panelOf(def.type);
  const el = useLift<HTMLElement>(lift);
  useModuleColors();
  const stop = (e: React.PointerEvent) => e.stopPropagation();
  const cls = 'mod' + (lift ? ' lifted' : '') + (selected ? ' sel' : '') + (mod.bypass ? ' bypassed' : '');
  const menu = (e: React.MouseEvent) => { e.preventDefault(); a.modMenu(e.clientX, e.clientY, mod.id); };
  const width = (def.widthOf ? mod.params[def.widthOf] ?? def.hp : def.hp) * HP_PX;
  // A row break is all handle; the empty line after it makes the next module start a new row
  if (def.rowBreak) return <>
    <section ref={el} className={cls + ' rowbreak'} data-mod={mod.id} style={{ '--acc': def.color } as React.CSSProperties} aria-label={def.full}>
      <div className="mod-head" onPointerDown={e => a.modDown(e, mod.id)} onContextMenu={menu} data-tip-title={def.name}
        data-tip={`${doc.purpose} Drag it to move it. To remove it, click it and press Delete, or use its menu: right-click it, or hold a finger on it.`} />
    </section>
    <i className="rowbreak-end" />
  </>;
  // Empty space is all handle too, but for the edge that sets its width
  if (def.space) return (
    <PanelContext.Provider value={{ mod, spec, a, dragDir, learn, ports, was, feeds, wide }}>
      <section ref={el} className={cls + ' indent'} data-mod={mod.id} style={{ width, '--acc': def.color } as React.CSSProperties} aria-label={def.full}>
        <div className="mod-head" onPointerDown={e => a.modDown(e, mod.id)} onContextMenu={menu} />
        <Body />
      </section>
    </PanelContext.Provider>
  );
  return (
    <PanelContext.Provider value={{ mod, spec, a, dragDir, learn, ports, was, feeds, wide }}>
      <section ref={el} className={def.widthOf ? cls + ' sized' : cls} data-mod={mod.id} style={{ width, '--acc': def.color } as React.CSSProperties} aria-label={def.full}>
        <i className="screw tl" /><i className="screw bl" /><i className="screw br" />
        <header className="mod-head" onPointerDown={e => a.modDown(e, mod.id)} onDoubleClick={mod.sub ? () => a.openSub(mod.id) : undefined}
          onContextMenu={menu}>
          {mod.bypass && <span className="byp-tag" data-tip={passesThrough(mod.type) ? 'Its input passes straight through, as if the module were not there. Ctrl+E, or Bypass in its menu, brings it back.' : 'It is silent. Ctrl+E, or Bypass in its menu, brings it back.'} data-tip-title="Bypassed">BYP</span>}
          <h3 data-tip="Drag the name to move the module. Click it to select the module (Shift-click for more), right-click it, or hold a finger on it, to copy, paste or duplicate." data-tip-title={`${def.full} · ${groupOf(def.type).label}`}>{def.name}</h3>
          <HelpButton of={{ def, doc }} onPointerDown={stop} onOpen={() => a.help(mod.type)} />
          <button className="x" aria-label={`Remove ${def.name}`} data-tip="Removes this module and every cable patched to it. Undo brings it back." data-tip-title={`Remove ${def.name}`}
            onPointerDown={stop} onClick={() => a.remove(mod.id)}>×</button>
        </header>
        <div className="mod-sub">{def.full}</div>
        {feeds && <FeedBadge feeds={feeds} />}
        <div className="body"><Body /></div>
      </section>
    </PanelContext.Provider>
  );
});
