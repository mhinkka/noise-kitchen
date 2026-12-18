// The load meter in the top bar: roughly how much of the computer's real-time audio budget the rack
// uses, so you can tell when it is close to crackling. Clicking it lists each module's share.
import { useEffect, useRef, useState } from 'react';
import { measureLoad, measureModules } from '../audio/offline';
import type { Patch } from '../core/types';
import { getDef } from '../modules';
import { useLatest } from './hooks';

/** How long the rack must stay unchanged before it is measured again, in ms. */
const SETTLE_MS = 1500;
/** Loads from these shares up are shown as getting high, and as too high. */
const WARN = 0.5, HIGH = 0.8;

/** What changes how heavy the rack is: its modules, their bypass, sample and voice-making cables. Not knob moves. */
const shapeOf = (p: Patch) =>
  p.modules.map(m => `${m.id}${m.bypass ? '!' : ''}${m.sample ?? ''}`).join() + '|' + p.cables.map(c => c.id).join();

const pct = (x: number) => `${Math.round(x * 100)}%`;
const level = (x: number) => (x >= HIGH ? 'high' : x >= WARN ? 'warn' : 'ok');

/**
 * The load meter for the rack `patch`. It measures by rendering half a second of the rack offline
 * and timing it, whenever the rack's modules or cables change and the page is visible. onReveal
 * scrolls a module into view, from the list of modules by load.
 */
export function LoadMeter({ patch, sampleRate, onReveal }: { patch: Patch; sampleRate: number; onReveal(id: string): void }) {
  const [load, setLoad] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [perModule, setPerModule] = useState<{ id: string; load: number }[] | null>(null);
  const patchRef = useLatest(patch);
  const box = useRef<HTMLDivElement>(null);
  const shape = shapeOf(patch);

  // Measure again a moment after the rack changes shape
  useEffect(() => {
    let live = true;
    const t = window.setTimeout(async () => {
      if (document.visibilityState !== 'visible') return;
      try { const x = await measureLoad(patchRef.current, sampleRate); if (live) setLoad(x); } catch { /* the browser cannot render offline */ }
    }, SETTLE_MS);
    return () => { live = false; clearTimeout(t); };
  }, [shape, sampleRate, patchRef]);

  // The per-module list is measured when opened, and closed by a press outside or Escape
  useEffect(() => {
    if (!open) return;
    let live = true;
    void measureModules(patchRef.current, sampleRate, () => !live).then(r => { if (live) setPerModule(r); });
    const down = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    addEventListener('pointerdown', down, true);
    addEventListener('keydown', key);
    return () => { live = false; removeEventListener('pointerdown', down, true); removeEventListener('keydown', key); };
  }, [open, sampleRate, patchRef]);

  const byId = new Map(patch.modules.map(m => [m.id, m]));
  const top = perModule?.filter(x => byId.has(x.id)).slice(0, 10) ?? [];
  const most = Math.max(0.01, ...top.map(x => x.load));

  return (
    <div className="loadm" ref={box}>
      <button className={'loadm-btn ' + (load === null ? '' : level(load))} aria-expanded={open} onClick={() => { setPerModule(null); setOpen(o => !o); }}
        data-tip="How much of this computer's real-time audio budget the rack uses, measured each time you add, remove or patch modules. Near 100% the sound starts to crackle. Click for each module's share."
        data-tip-title="Audio load">
        <span className="loadm-bar"><i style={{ width: load === null ? 0 : pct(Math.min(1, load)) }} /></span>
        CPU {load === null ? '…' : pct(load)}
      </button>
      {open && (
        <div className="loadm-pop" role="dialog" aria-label="Load by module">
          <p className="loadm-head">Heaviest modules, each measured on its own</p>
          {!perModule && <p className="loadm-note">Measuring…</p>}
          {perModule && !top.length && <p className="loadm-note">No modules to measure.</p>}
          <ol>
            {top.map(x => {
              const d = getDef(byId.get(x.id)!.type);
              return (
                <li key={x.id}>
                  <button onClick={() => { onReveal(x.id); setOpen(false); }} title="Show this module in the rack">
                    <i className="pm-bar" style={{ background: d.color }} /><b>{d.name}</b>
                    <span className="loadm-bar"><i style={{ width: pct(x.load / most) }} /></span>
                    <span className="pm-n">{x.load < 0.005 ? '<1%' : pct(x.load)}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="loadm-note">Rough figures: a module also costs more with more voices, and the browser shares the work with other tabs. Bypassed modules cost nothing and are left out.</p>
        </div>
      )}
    </div>
  );
}
