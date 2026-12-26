// A row of buttons in a module's panel for a setting with a few named choices, each with a tooltip of its own: the modes of CHORUS and DDL-2, the
// models of MACRO, the warps of WAVE.
import { changedKnob } from '../core/undoLabels';
import { usePanel } from './context';

/** The buttons. p: the parameter; what: what a choice is called, as "mode"; docs: what each does; classOf: more classes for one. */
export function ModeButtons({ p, names, docs, what, className = '', titleOf, classOf }: {
  p: string; names: readonly string[]; docs: readonly string[]; what: string; className?: string; titleOf?(i: number): string; classOf?(i: number): string;
}) {
  const { mod, spec, a } = usePanel(), current = Math.round(mod.params[p] ?? 0), { name: module } = spec.def;
  return (
    <div className={`models ${className}`} role="radiogroup" aria-label={`${module} ${what}`}>
      {names.map((name, i) => (
        <button key={name} role="radio" aria-checked={i === current} className={`model${classOf?.(i) ?? ''}${i === current ? ' on' : ''}`}
          data-tip-title={titleOf?.(i) ?? `${module} ${what}: ${name}`} data-tip={docs[i]}
          onClick={() => { a.begin(changedKnob(mod, p)); a.setParam(mod.id, p, i); }}>{name}</button>
      ))}
    </div>
  );
}
