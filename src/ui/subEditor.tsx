// The Edit sub-patch dialog: its name, its jacks' labels, and which knobs inside it shows on its panel.
// Every change applies at once, so the panel updates while you edit and closing the dialog in any way
// keeps what you changed; only Cancel puts things back as they were.
import { useEffect, useRef, useState } from 'react';
import { defOf, knobChoices, MAX_KNOBS, MAX_NAME, type SubKnob, type SubPatch, type SubPort } from '../core/subpatch';
import type { End, ModuleState } from '../core/types';

/** What the dialog changes, as editSub (core/subpatch.ts) takes it. */
export interface SubChange { name: string; ins: SubPort[]; outs: SubPort[]; knobs: SubKnob[] }

/** "VCF In, VCO V/Oct": the inner jacks a sub-patch jack reaches. */
function reaches(s: SubPatch, ends: End[], out: boolean) {
  return ends.map(e => {
    const im = s.patch.modules.find(x => x.id === e.m);
    if (!im) return '?';
    const d = defOf(im);
    return `${d.name} ${(out ? d.outputs : d.inputs).find(x => x.id === e.p)?.label ?? e.p}`;
  }).join(', ');
}

/**
 * The dialog for sub-patch module mod. isNew: just made, so the title says so. onChange applies each
 * change as it is made; onCancel puts back the sub-patch as it was when the dialog opened.
 */
export function SubEditor({ mod, isNew, onChange, onCancel, onClose }: {
  mod: ModuleState; isNew: boolean; onChange(c: SubChange): void; onCancel(): void; onClose(): void;
}) {
  const s = mod.sub!;
  const [draft, setDraft] = useState<SubChange>(() => ({ name: s.name, ins: s.ins, outs: s.outs, knobs: s.knobs }));
  const { name, ins, outs, knobs } = draft;
  /** Changes the draft and applies it to the sub-patch straight away. */
  const edit = (fn: (d: SubChange) => SubChange) => { const next = fn(draft); setDraft(next); onChange(next); };
  const setName = (name: string) => edit(d => ({ ...d, name }));
  const setIns = (f: (xs: SubPort[]) => SubPort[]) => edit(d => ({ ...d, ins: f(d.ins) }));
  const setOuts = (f: (xs: SubPort[]) => SubPort[]) => edit(d => ({ ...d, outs: f(d.outs) }));
  const setKnobs = (f: (xs: SubKnob[]) => SubKnob[]) => edit(d => ({ ...d, knobs: f(d.knobs) }));
  const nameBox = useRef<HTMLInputElement>(null);
  const choices = knobChoices(s);
  const modules = [...new Set(choices.map(c => c.m))];

  useEffect(() => {
    nameBox.current?.select();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [onClose]);

  const shown = (m: string, p: string) => knobs.find(k => k.m === m && k.p === p);
  /** Shows or hides a knob. A shown knob keeps its id, so a MIDI mapping on it survives other edits. */
  const toggle = (c: (typeof choices)[number], on: boolean) => {
    if (!on) { setKnobs(ks => ks.filter(k => !(k.m === c.m && k.p === c.p))); return; }
    setKnobs(ks => {
      let n = 1;
      while (ks.some(k => k.id === `k${n}`)) n++;
      // The module name is added when another module inside has a knob of the same name
      const same = choices.filter(x => x.label === c.label).length > 1;
      return [...ks, { id: `k${n}`, m: c.m, p: c.p, label: same ? `${c.module} ${c.label}` : c.label }];
    });
  };
  const relabel = <T extends { id: string; label: string }>(set: (f: (xs: T[]) => T[]) => void, id: string, label: string) =>
    set(xs => xs.map(x => (x.id === id ? { ...x, label: label.slice(0, 24) } : x)));

  const portRows = (list: SubPort[], set: typeof setIns, out: boolean) => list.length === 0
    ? <p className="empty">None: no cable {out ? 'left' : 'came into'} the modules when it was made.</p>
    : <ul className="sub-ports">{list.map(x => (
      <li key={x.id}>
        <input value={x.label} maxLength={24} aria-label={`${out ? 'Output' : 'Input'} label`} onChange={e => relabel(set, x.id, e.target.value)} />
        <span>{out ? 'from' : 'feeds'} {reaches(s, x.ends, out)}</span>
      </li>
    ))}</ul>;

  return (
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lib" role="dialog" aria-modal="true" aria-labelledby="sub-title">
        <header>
          <h2 id="sub-title">{isNew ? 'New sub-patch' : 'Edit sub-patch'}</h2>
          <button className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        {/* Return in a text box only confirms that box: changes are already applied, so it leaves the box rather than closing */}
        <form className="lib-grid" onSubmit={e => e.preventDefault()}
          onKeyDown={e => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.type !== 'checkbox') { e.preventDefault(); e.target.blur(); } }}>
          <section>
            <h3>Name</h3>
            <input ref={nameBox} value={name} maxLength={MAX_NAME} aria-label="Name" onChange={e => setName(e.target.value.toUpperCase())} />
            <h3>Input jacks</h3>
            {portRows(ins, setIns, false)}
            <h3>Output jacks</h3>
            {portRows(outs, setOuts, true)}
            <p className="empty">Jacks come from the cables that crossed into or out of the modules when it was made. To change them, Ungroup it, re-patch, and make it again.</p>
          </section>
          <section>
            <h3>Knobs on its panel <span className="sub-n">{knobs.length} of {MAX_KNOBS}</span></h3>
            <p className="empty">Tick the knobs inside to show on the panel. Knobs left out keep their setting.</p>
            {modules.map(m => {
              const mine = choices.filter(c => c.m === m);
              return (
                <fieldset key={m} className="sub-mod">
                  <legend>{mine[0].module}</legend>
                  {mine.map(c => {
                    const k = shown(c.m, c.p);
                    return (
                      <div key={c.p} className="sub-knob">
                        <label><input type="checkbox" checked={!!k} disabled={!k && knobs.length >= MAX_KNOBS} onChange={e => toggle(c, e.target.checked)} />{c.label}</label>
                        {k && <input value={k.label} maxLength={24} aria-label={`Label for ${c.module} ${c.label}`} onChange={e => relabel(setKnobs, k.id, e.target.value)} />}
                      </div>
                    );
                  })}
                </fieldset>
              );
            })}
            <div className="filebtns">
              <button type="button" className="primary" onClick={onClose}>Done</button>
              <button type="button" onClick={() => { onCancel(); onClose(); }} title="Put back the name, labels and knobs it had when this opened">Cancel</button>
            </div>
          </section>
        </form>
      </div>
    </div>
  );
}
