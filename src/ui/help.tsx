import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { ModType, PortDef } from '../core/types';
import { groupColor, groupOf } from '../core/moduleGroups';
import { readable } from '../core/themes';
import { getDef, getSpec } from '../modules';
import { useTheme } from './themes';

const KIND: Record<PortDef['kind'], string> = { audio: 'Audio', cv: 'CV', gate: 'Gate' };

/** The help window of a module type: what it does, how to use it, and every control and jack. */
export function ModuleHelp({ type, onClose }: { type: ModType; onClose(): void }) {
  const { def, doc } = getSpec(type);
  const family = groupOf(type), theme = useTheme();
  const kin = family.types.filter(t => t !== type).map(t => getDef(t).name);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    // On the document, so that the dialogs it may lie over, which listen on the window, don't hear it
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('keydown', esc); prev?.focus?.(); };
  }, [onClose]);

  // Sequencer step knobs and gates are documented once each, not 16 times
  const params = def.params.filter(p => !/^[pg][1-7]$/.test(p.id));
  const label = (id: string, l: string) => (id === 'p0' ? 'Step pitch (1–8)' : id === 'g0' ? 'Step gate (1–8)' : l);
  const ports = (title: string, list: PortDef[], text: Record<string, string>) => list.length > 0 && (
    <>
      <h3>{title}</h3>
      <dl>
        {list.map(p => (
          <div key={p.id}><dt>{p.label} <small>{KIND[p.kind]}</small></dt><dd>{text[p.id]}</dd></div>
        ))}
      </dl>
    </>
  );

  // On the page itself, as the dialogs it may lie over are
  return createPortal(
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="help" role="dialog" aria-modal="true" aria-labelledby="help-title" style={{ '--acc': def.color, '--acc-ink': readable(def.color, theme.colors.dialog) } as React.CSSProperties}>
        <header>
          <div>
            <h2 id="help-title">{def.name}</h2>
            <p>{def.full}</p>
            <p className="help-family"><i className="pm-bar" style={{ background: groupColor(family) }} />{family.label}</p>
          </div>
          <button ref={close} className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="help-body">
          <p className="about">{doc.about}</p>
          {kin.length > 0 && <p className="kin">Other {family.label.toLowerCase()} modules: {kin.join(', ')}.</p>}
          <h3>How to use it</h3>
          <ol>{doc.usage.map((u, i) => <li key={i}>{u}</li>)}</ol>
          {params.length > 0 && (
            <>
              <h3>Controls</h3>
              <dl>
                {params.map(p => <div key={p.id}><dt>{label(p.id, p.label)}</dt><dd>{doc.params[p.id]}</dd></div>)}
              </dl>
            </>
          )}
          {doc.extra && (
            <>
              <h3>Other controls</h3>
              <dl>{Object.entries(doc.extra).map(([k, x]) => <div key={k}><dt>{x.label}</dt><dd>{x.text}</dd></div>)}</dl>
            </>
          )}
          {ports('Inputs', def.inputs, doc.inputs)}
          {ports('Outputs', def.outputs, doc.outputs)}
          {doc.tips && (
            <>
              <h3>Tips</h3>
              <ul>{doc.tips.map((t, i) => <li key={i}>{t}</li>)}</ul>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
