// The list of a sub-patch's input or output jacks in its Edit dialog: rename them, remove them, and add
// new ones that lead to any jack inside.
import { defOf, jackChoices, MAX_PORTS, type SubPatch, type SubPort } from '../core/subpatch';
import type { End } from '../core/types';

/** Most jacks on each side of a sub-patch panel. */
const MAX_SIDE = MAX_PORTS / 2;

/** "VCF In, VCO V/Oct": the inner jacks a sub-patch jack reaches. */
function reaches(s: SubPatch, ends: End[], out: boolean) {
  return ends.map(e => {
    const im = s.patch.modules.find(x => x.id === e.m);
    if (!im) return '?';
    const d = defOf(im);
    return `${d.name} ${(out ? d.outputs : d.inputs).find(x => x.id === e.p)?.label ?? e.p}`;
  }).join(', ');
}

const key = (e: End) => `${e.m}:${e.p}`;

/**
 * The inputs (out false) or outputs (out true) of sub-patch s. ports is the list being edited, which
 * may differ from s's own while the dialog applies it; onChange gets the new list.
 */
export function SubPortList({ s, ports, out, onChange }: { s: SubPatch; ports: SubPort[]; out: boolean; onChange(ports: SubPort[]): void }) {
  const side = out ? 'output' : 'input';
  // Outputs not shown yet; for inputs any inner input, as one input may feed several inner jacks
  const used = new Set(ports.flatMap(x => x.ends.map(key)));
  const free = jackChoices(s, out).filter(c => !used.has(key(c.e)));

  /** Adds a jack leading to inner jack e, named after it (with the module name if another jack has that name). */
  const add = (e: End) => {
    const c = free.find(x => key(x.e) === key(e));
    if (!c) return;
    let n = 1;
    while (ports.some(x => x.id === `${out ? 'o' : 'i'}${n}`)) n++;
    const label = ports.some(x => x.label === c.label) ? `${c.module} ${c.label}` : c.label;
    onChange([...ports, { id: `${out ? 'o' : 'i'}${n}`, label, ends: [e] }]);
  };

  return <>
    {ports.length === 0
      ? <p className="empty">No {side} jacks.</p>
      : <ul className="sub-ports">{ports.map(x => (
        <li key={x.id}>
          <input value={x.label} maxLength={24} aria-label={`${side} label`}
            onChange={e => onChange(ports.map(y => (y.id === x.id ? { ...y, label: e.target.value.slice(0, 24) } : y)))} />
          <span>{out ? 'from' : 'feeds'} {reaches(s, x.ends, out)}</span>
          <button type="button" className="sub-del" aria-label={`Remove the ${side} ${x.label}`}
            title={`Remove this ${side}: cables plugged into it outside are unplugged`} onClick={() => onChange(ports.filter(y => y.id !== x.id))}>×</button>
        </li>
      ))}</ul>}
    {ports.length < MAX_SIDE && free.length > 0 && (
      <select className="sub-add" value="" aria-label={`Add an ${side} jack`} onChange={e => { const [m, p] = e.target.value.split(':'); add({ m, p }); }}>
        <option value="">+ Add an {side} jack…</option>
        {free.map(c => <option key={key(c.e)} value={key(c.e)}>{c.module} {c.label}</option>)}
      </select>
    )}
  </>;
}
