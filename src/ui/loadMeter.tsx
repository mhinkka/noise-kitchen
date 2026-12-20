// The load meter in the top bar: roughly how much of the computer's real-time audio budget the rack
// uses, so you can tell when it is close to crackling. Clicking it lists each module's share.
import { useEffect, useRef, useState } from 'react';
import { measureLoad, measureModules } from '../audio/offline';
import { songEnginePatch, type Song } from '../core/song';
import type { Patch } from '../core/types';
import { defOf } from '../core/subpatch';
import { RACK, uiLoad, uiLoadByOwner, useLatest } from './hooks';

/** How long the rack must stay unchanged before it is measured again, in ms. */
const SETTLE_MS = 1500;
/** Loads from these shares up are shown as getting high, and as too high. */
const WARN = 0.5, HIGH = 0.8;

/** What changes how heavy the rack is: its modules, their bypass, sample and voice-making cables. Not knob moves. */
export const patchShape = (p: Patch) =>
  p.modules.map(m => `${m.id}${m.bypass ? '!' : ''}${m.sample ?? ''}`).join() + '|' + p.cables.map(c => c.id).join();

const pct = (x: number) => `${Math.round(x * 100)}%`;
/** How a load is coloured: 'ok', 'warn' when it is getting high, or 'high' when it is too high. */
export const loadLevel = (x: number) => (x >= HIGH ? 'high' : x >= WARN ? 'warn' : 'ok');

/** The same for every track that is switched on. */
const songShape = (s: Song) => s.tracks.filter(t => !t.off).map(t => `${t.id}=${patchShape(t.instrument)}`).join(';');

/**
 * The load meter for a whole song. It measures by rendering half a second of it offline and timing
 * that, whenever modules or cables change and the page is visible. Its list of modules by load is for
 * `patch`, the instrument on show; onReveal scrolls one of them into view.
 */
export function LoadMeter({ song, patch, sampleRate, onReveal }: { song: Song; patch: Patch; sampleRate: number; onReveal(id: string): void }) {
  const [load, setLoad] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  /** Share of the page's time spent redrawing live displays, read once a second (see uiLoad). */
  const [ui, setUi] = useState(0);
  /** The same split by module (RACK for the jack lights), read while the list is open. */
  const [uiBy, setUiBy] = useState<ReadonlyMap<string, number>>(new Map());
  useEffect(() => {
    const t = window.setInterval(() => {
      setUi(x => { const v = uiLoad(); return Math.abs(v - x) < 0.001 ? x : v; });
      if (open) setUiBy(uiLoadByOwner());
    }, 1000);
    return () => clearInterval(t);
  }, [open]);
  const [perModule, setPerModule] = useState<{ id: string; load: number }[] | null>(null);
  const patchRef = useLatest(patch);
  const songRef = useLatest(song);
  const box = useRef<HTMLDivElement>(null);
  const shape = songShape(song);

  // Measure again a moment after the rack changes shape
  useEffect(() => {
    let live = true;
    const t = window.setTimeout(async () => {
      if (document.visibilityState !== 'visible') return;
      try { const x = await measureLoad(songEnginePatch(songRef.current), sampleRate); if (live) setLoad(x); } catch { /* the browser cannot render offline */ }
    }, SETTLE_MS);
    return () => { live = false; clearTimeout(t); };
  }, [shape, sampleRate, songRef]);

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
  // One row per module with sound or display load (a bypassed module can still draw), heaviest in total first
  const rows = (() => {
    if (!perModule) return [];
    const sound = new Map(perModule.map(x => [x.id, x.load]));
    const ids = new Set([...sound.keys(), ...[...uiBy.keys()].filter(k => k !== RACK)]);
    return [...ids].filter(id => byId.has(id))
      .map(id => ({ id, sound: sound.get(id) ?? 0, ui: uiBy.get(id) ?? 0 }))
      .sort((a, b) => b.sound + b.ui - (a.sound + a.ui)).slice(0, 10);
  })();
  const rackUi = uiBy.get(RACK) ?? 0;
  const most = Math.max(0.01, rackUi, ...rows.map(x => x.sound + x.ui));
  const fig = (x: number) => (x <= 0 ? '0%' : x < 0.005 ? '<1%' : pct(x));
  /** A bar of a row: its sound share, then its display share, on the scale of the heaviest row. */
  const bar = (s: number, u: number) => (
    <span className="loadm-bar stacked"><i style={{ width: pct(s / most) }} /><i className="ui" style={{ width: pct(u / most) }} /></span>
  );

  return (
    <div className="loadm" ref={box}>
      <button className="loadm-btn" aria-expanded={open} onClick={() => { setPerModule(null); setOpen(o => !o); }}
        data-tip="Sound: how much of this computer's real-time audio budget the sound of all tracks uses, measured each time you add, remove or patch modules; near 100% the sound starts to crackle. UI: how much of the page's time goes to redrawing scopes, meters and lights, updated every second; lower it with Live displays in Settings. Click for each module's share."
        data-tip-title="CPU: sound and display load">
        <span className="loadm-cpu">CPU</span>
        {/* One bar for both: the sound's share in its own colour, then the display redraws' share after it */}
        <span className="loadm-bar stacked">
          <i style={{ width: load === null ? 0 : pct(Math.min(1, load)) }} />
          <i className="ui" style={{ width: pct(Math.min(Math.max(0, 1 - (load ?? 0)), ui)) }} />
        </span>
        <span className={'loadm-snd ' + (load === null ? '' : loadLevel(load))}>Sound {load === null ? '…' : pct(load)}</span>
        <span className={'loadm-ui ' + loadLevel(ui * 2)}>UI {ui > 0 && ui < 0.005 ? '<1%' : pct(ui)}</span>
      </button>
      {open && (
        <div className="loadm-pop" role="dialog" aria-label="Load by module">
          <p className="loadm-head">Heaviest modules{song.tracks.length > 1 ? ' of this track' : ''}: <span className="loadm-snd">sound</span> + <span className="loadm-ui-k">UI</span></p>
          {!perModule && <p className="loadm-note">Measuring…</p>}
          {perModule && !rows.length && <p className="loadm-note">No modules to measure.</p>}
          <ol>
            {rows.map(x => {
              const d = defOf(byId.get(x.id)!);
              return (
                <li key={x.id}>
                  <button onClick={() => { onReveal(x.id); setOpen(false); }} title="Show this module in the rack">
                    <i className="pm-bar" style={{ background: d.color }} /><b>{d.name}</b>
                    {bar(x.sound, x.ui)}
                    <span className="loadm-fig"><span className="loadm-snd">{fig(x.sound)}</span> <span className="loadm-ui-k">{fig(x.ui)}</span></span>
                  </button>
                </li>
              );
            })}
            {perModule && rackUi > 0 && (
              <li className="loadm-rack" title="The glowing jacks and plugs across the rack">
                <i className="pm-bar" style={{ background: '#6a6d75' }} /><b>Jack lights</b>
                {bar(0, rackUi)}
                <span className="loadm-fig"><span className="loadm-snd">–</span> <span className="loadm-ui-k">{fig(rackUi)}</span></span>
              </li>
            )}
          </ol>
          <p className="loadm-note">Sound is measured by rendering each module on its own; UI is the time each module's live display takes to redraw, over the last second. UI runs beside the sound, not in it, but when it is high sequencer timing can slip: set Live displays slower in Settings.</p>
          <p className="loadm-note">Rough figures, as when every voice sounds: voices of polyphonic modules rest while they are silent. A module also costs more with more voices, and the browser shares the work with other tabs. Bypassed modules cost nothing and are left out.</p>
        </div>
      )}
    </div>
  );
}
