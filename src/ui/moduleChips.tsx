// The modules an instrument or sub-patch uses, drawn as a row of chips, each with its module family's
// colour and how many there are. Shared by menu tooltips and the Instrument properties dialog.
import { moduleUseText, type ModuleUse } from '../core/instrumentInfo';
import { moduleTip } from './moduleTip';
import { TIP_PRESS } from './properties/tipOpens';

/**
 * The chips for a list of module uses; "None" for an empty list. A sub-patch opens up into a group:
 * its name, then the chips of the modules inside, on a background tinted with its colour and with a
 * bottom border in that colour, so what belongs to it stays visible. Groups nest for sub-patches within.
 * The chips flow like words in a line of text, so a group starts right after the chip before it and
 * breaks across lines (each line's piece keeping its tint and border) instead of leaving gaps.
 * onPick: a chip was pressed, told with the sub-patches it is in before it, from the outermost.
 */
export function ModuleChips({ uses, onPick }: { uses: readonly ModuleUse[]; onPick?: PickModule }) {
  if (!uses.length) return <div className="modchips none">None yet</div>;
  // Lines are spaced for the deepest nesting, as each level of group adds a band around its chips
  const style = { '--md': Math.max(0, ...uses.map(depth)) } as React.CSSProperties;
  return <div className="modchips" style={style}>{uses.map(u => <Chip key={chipKey(u)} u={u} onPick={onPick} />)}</div>;
}

type PickModule = (path: readonly ModuleUse[]) => void;

/** How many levels of opened-up sub-patches a module use holds: 0 for a module, 1 for a sub-patch of modules. */
const depth = (u: ModuleUse): number => (u.inner?.length ? 1 + Math.max(0, ...u.inner.map(depth)) : 0);

/** A React key for a module use: a sub-patch and a module may share a name. */
const chipKey = (u: ModuleUse) => (u.sub === undefined ? '' : 'sub:') + u.name;

/**
 * The tooltip attributes of a module use: a module's as in the Add module panel (what it is for, and how
 * many the instrument has), or a sub-patch's name and size.
 */
function tipOf(u: ModuleUse) {
  const t = u.type ? moduleTip(u.type, u.count > 1 ? u.count : 0, 'In this instrument') : { title: `${u.name} · sub-patch`, text: moduleUseText(u) };
  return { 'data-tip': t.text, 'data-tip-title': t.title };
}

/** One module's chip, or one sub-patch's group, which draws its contents with this same function. */
function Chip({ u, onPick }: { u: ModuleUse; onPick?: PickModule }) {
  const pick = onPick && { role: 'button', tabIndex: 0, [TIP_PRESS]: '', onClick: () => onPick([u]), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick([u]); } } };
  const style = { '--mc': u.color } as React.CSSProperties;
  const label = <>{u.name}{u.count > 1 && <small>×{u.count}</small>}</>;
  if (!u.inner?.length) return <i className={'modchip' + (u.sub === undefined ? '' : ' modsub')} style={style} {...tipOf(u)} {...pick}>{label}</i>;
  // A group's band reaches further out the more groups it holds, so the bands of nested groups show inside it
  return (
    <span className="modgroup" style={{ ...style, '--gd': depth(u) } as React.CSSProperties}>
      <i className="modchip modsub" {...tipOf(u)} {...pick}>{label}</i>
      {u.inner.map(x => <Chip key={chipKey(x)} u={x} onPick={onPick && (path => onPick([u, ...path]))} />)}
    </span>
  );
}

/** The data attribute that hands a module list to the page's tooltip, beside data-tip. */
export const TIP_MODULES = 'data-tip-mods';

/** The module list as that attribute's value. */
export const tipModules = (uses: readonly ModuleUse[]) => JSON.stringify(uses);

/** The module list an element hands to the tooltip, or null when it has none (or it is damaged). */
export function readTipModules(el: HTMLElement): ModuleUse[] | null {
  const raw = el.getAttribute(TIP_MODULES);
  if (!raw) return null;
  try { const x = JSON.parse(raw); return Array.isArray(x) ? x : null; } catch { return null; }
}
