// The Presets dialog of one module: saves its settings under a name, and loads or removes the presets
// saved for its type. Loading keeps the dialog open, so presets can be tried one after another.
import { useEffect, useState } from 'react';
import { MAX_PRESET_NAME, presetName, type ModulePreset } from '../core/modulePresets';
import type { ModuleState } from '../core/types';
import { deletePreset, presetsFor, savePreset } from './modulePresetStore';

/** The Presets dialog for module `mod`, shown as `title`. onLoad loads a preset into the module. */
export function PresetDialog({ mod, title, onLoad, onClose }: {
  mod: ModuleState; title: string; onLoad(p: ModulePreset): void; onClose(): void;
}) {
  const [list, setList] = useState(() => presetsFor(mod.type));
  const [name, setName] = useState('');
  const [note, setNote] = useState<{ t: string; bad?: boolean } | null>(null);
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [onClose]);

  const save = () => {
    const n = presetName(name);
    if (!n) { setNote({ t: 'Type a name for the preset first.', bad: true }); return; }
    const r = savePreset(mod, n);
    if (!r) { setNote({ t: 'This browser would not let the page store data.', bad: true }); return; }
    setList(presetsFor(mod.type));
    setCurrent(n);
    setName('');
    setNote({ t: r.replaced ? `Replaced the preset “${n}”.` : `Saved the preset “${n}”.` });
  };
  const load = (p: ModulePreset) => { onLoad(p); setCurrent(p.name); setNote({ t: `Loaded “${p.name}”. Undo (Ctrl+Z) brings back the settings before.` }); };
  const remove = (p: ModulePreset) => {
    deletePreset(p.type, p.name);
    setList(presetsFor(mod.type));
    setNote({ t: `Removed the preset “${p.name}”.` });
  };

  return (
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lib small" role="dialog" aria-modal="true" aria-labelledby="preset-title">
        <header>
          <h2 id="preset-title">{title} presets</h2>
          <button className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <section className="lib-one">
          <p className="empty">A preset keeps this module’s knob settings{mod.sample ? ' and its sample' : mod.multi ? ', its samples and its envelopes' : mod.type === 'wave' ? ' and its wavetable' : ''}{mod.code !== undefined ? ', its code and its name' : ''}, to load into any {title} module. Presets are kept in this browser.</p>
          <div className="sharerow presetrow">
            <input value={name} maxLength={MAX_PRESET_NAME} placeholder="Name for the current settings" aria-label="Preset name"
              onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') save(); }} />
            <button className="primary" onClick={save}>Save</button>
          </div>
          {note && <p className={'note' + (note.bad ? ' bad' : '')} role="status">{note.t}</p>}
          {list.length === 0
            ? <p className="empty">No {title} presets saved yet.</p>
            : <ul className="presetlist">
              {list.map(p => (
                <li key={p.name} className={p.name === current ? 'cur' : undefined}>
                  <button className="presetload" onClick={() => load(p)}>{p.name}</button>
                  <button className="presetdel" onClick={() => remove(p)} aria-label={`Remove the preset ${p.name}`} title="Remove">×</button>
                </li>
              ))}
            </ul>}
        </section>
      </div>
    </div>
  );
}
