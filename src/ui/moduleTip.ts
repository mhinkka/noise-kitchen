// A module's tooltip: its name and full name as the title, then what it is for. Shared by the Add
// module menu, Instruments by Module and the module chips of Instrument properties.
import type { ModType } from '../core/types';
import { getDef, getSpec } from '../modules';

/**
 * The tooltip of module type t. count: how many there are where it is shown, told after a label such
 * as "In the rack"; left out when 0.
 */
export function moduleTip(t: ModType, count = 0, where = 'In the rack'): { title: string; text: string } {
  const d = getDef(t);
  return { title: `${d.name} · ${d.full}`, text: getSpec(t).doc.purpose + (count ? ` ${where}: ${count}.` : '') };
}
