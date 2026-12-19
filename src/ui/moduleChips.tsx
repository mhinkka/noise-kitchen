// The modules an instrument or sub-patch uses, drawn as a row of chips, each with its module family's
// colour and how many there are. Shared by menu tooltips and the Instrument properties dialog.
import { moduleUseText, type ModuleUse } from '../core/instrumentInfo';
import { moduleTip } from './moduleTip';

/**
 * The chips for a list of module uses; "None" for an empty list. A sub-patch opens up into a group:
 * its name, then the chips of the modules inside, on a background tinted with its colour and with a
 * bottom border in that colour, so what belongs to it stays visible. Groups nest for sub-patches within.
 */
export function ModuleChips({ uses }: { uses: readonly ModuleUse[] }) {
  if (!uses.length) return <div className="modchips none">None yet</div>;
  return <div className="modchips">{uses.map(u => <Chip key={chipKey(u)} u={u} />)}</div>;
}

/** A React key for a module use: a sub-patch and a module may share a name. */
const chipKey = (u: ModuleUse) => (u.sub === undefined ? '' : 'sub:') + u.name;

/**
 * The tooltip attributes of a module use: a module's as in the Add module menu (what it is for, and how
 * many the instrument has), or a sub-patch's name and size.
 */
function tipOf(u: ModuleUse) {
  const t = u.type ? moduleTip(u.type, u.count > 1 ? u.count : 0, 'In this instrument') : { title: `${u.name} · sub-patch`, text: moduleUseText(u) };
  return { 'data-tip': t.text, 'data-tip-title': t.title };
}

/** One module's chip, or one sub-patch's group, which draws its contents with this same function. */
function Chip({ u }: { u: ModuleUse }) {
  const style = { '--mc': u.color } as React.CSSProperties;
  const label = <>{u.name}{u.count > 1 && <small>×{u.count}</small>}</>;
  if (!u.inner?.length) return <i className={'modchip' + (u.sub === undefined ? '' : ' sub')} style={style} {...tipOf(u)}>{label}</i>;
  return (
    <span className="modgroup" style={style}>
      <i className="modchip sub" {...tipOf(u)}>{label}</i>
      {u.inner.map(x => <Chip key={chipKey(x)} u={x} />)}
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
