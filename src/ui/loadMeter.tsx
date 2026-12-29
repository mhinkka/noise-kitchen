// The load meter in the top bar: roughly how much of the computer's real-time audio budget the rack
// uses, so you can tell when it is close to crackling. Clicking it lists the share of each track, and of each module of
// the one on show. Also that track's own figure, for the instrument view's toolbar.
import { useEffect, useRef, useState } from 'react';
import type { Engine } from '../audio/Engine';
import { measureModules } from '../audio/offline';
import { samplesOf } from '../core/multi';
import { isOn } from '../core/groups';
import { trackName, type Song, type Track } from '../core/song';
import type { Patch } from '../core/types';
import { defOf } from '../core/subpatch';
import { RACK, uiLoad, uiLoadByOwner, useLatest } from './hooks';
import { useSoundLoad, type Resting } from './useSoundLoad';

/** Loads from these shares up are shown as getting high, and as too high. */
const WARN = 0.5, HIGH = 0.8;

/** What changes how heavy the rack is: its modules, their bypass, sample and voice-making cables. Not knob moves. */
export const patchShape = (p: Patch) =>
  p.modules.map(m => `${m.id}${m.bypass ? '!' : ''}${samplesOf(m).join('+')}`).join() + '|' + p.cables.map(c => c.id).join();

const pct = (x: number) => `${Math.round(x * 100)}%`;
const fig = (x: number) => (x <= 0 ? '0%' : x < 0.005 ? '<1%' : pct(x));
/** The bar of a row: its sound share, then its display share, both of the heaviest row. */
const LoadBar = ({ sound, ui }: { sound: number; ui: number }) => <span className="loadm-bar stacked"><i style={{ width: pct(sound) }} /><i className="ui" style={{ width: pct(ui) }} /></span>;
/** How a load is coloured: 'ok', 'warn' when it is getting high, or 'high' when it is too high. */
export const loadLevel = (x: number) => (x >= HIGH ? 'high' : x >= WARN ? 'warn' : 'ok');

/** The figure of the track on show: '…' until it is measured. */
export const TrackLoad = ({ load }: { load?: number }) => (
  <span className={'trk-load ' + (load === undefined ? '' : loadLevel(load))} title="How much of the computer this track’s sound takes while all its voices sound, roughly. Click CPU in the main toolbar for all tracks. Freezing the track, in its ⋯ menu, spares that.">{load === undefined ? '…' : pct(load)}</span>
);

/** One row of the lists: what it is, in its colour, and its share as a bar on the scale of the heaviest. ui: the display's share, where that is known. */
function LoadRow({ color, name, sound, ui, most, title, current, onClick }: { color: string; name: string; sound: number; ui?: number; most: number; title: string; current?: boolean; onClick(): void }) {
  return (
    <li>
      <button onClick={onClick} title={title} aria-current={current}>
        <i className="pm-bar" style={{ background: color }} /><b>{name}</b>
        <LoadBar sound={sound / most} ui={(ui ?? 0) / most} />
        <span className="loadm-fig"><span className="loadm-snd">{fig(sound)}</span>{ui !== undefined && <> <span className="loadm-ui-k">{fig(ui)}</span></>}</span>
      </button>
    </li>
  );
}

/** The same for every track that is switched on and does not rest. */
const songShape = (s: Song, resting: Resting) => s.tracks.filter(t => !t.off && !resting.has(t.id)).map(t => `${t.id}=${patchShape(t.instrument)}`).join(';');

/**
 * The load meter for a whole song. What the sound takes is timed offline whenever modules or cables change,
 * and then follows the voices that sound (useSoundLoad.ts). Its list of modules by load is for
 * the instrument of `track`, the one on show; onReveal scrolls one of them into view. loads: what each track takes, once measured; onTrack shows one. resting: the frozen tracks that play as recordings.
 */
export function LoadMeter({ engine, song, resting, loads, track, onTrack, onReveal }: {
  engine: Engine; song: Song; resting: Resting; loads: ReadonlyMap<string, number>; track: Track; onTrack(id: string): void; onReveal(id: string): void;
}) {
  const patch = track.instrument;
  const { sampleRate } = engine.ctx;
  const sound = useSoundLoad(engine, song, resting, songShape(song, resting)), load = sound && sound.now;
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
  const box = useRef<HTMLDivElement>(null);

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
  // The tracks that take something, heaviest first; one not measured yet comes last
  const heard = song.tracks.filter(t => isOn(song, t) && !resting.has(t.id));
  const measured = heard.flatMap(t => { const load = loads.get(t.id); return load === undefined ? [] : [{ t, load }]; }).sort((a, b) => b.load - a.load);
  const mostOfTracks = Math.max(0.01, ...measured.map(x => x.load));

  return (
    <div className="loadm" ref={box}>
      <button className="loadm-btn" aria-expanded={open} onClick={() => { setPerModule(null); setOpen(o => !o); }}
        data-tip="Rough estimates, as browsers do not tell the real load. Sound: how much of this computer's real-time audio budget the sound of all tracks uses now. It goes up with the notes that sound, and near 100% the sound starts to crackle. UI: how much of the page's time goes to redrawing scopes, meters and lights, updated every second; lower it with Live displays in Settings. Click for the share of each track and module."
        data-tip-title="CPU: estimated sound and display load">
        <span className="loadm-cpu">CPU <small>estimate</small></span>
        {/* One bar for both: the sound's share in its own colour, then the display redraws' share after it */}
        <span className="loadm-bar stacked">
          <i style={{ width: load === null ? 0 : pct(Math.min(1, load)) }} />
          <i className="ui" style={{ width: pct(Math.min(Math.max(0, 1 - (load ?? 0)), ui)) }} />
        </span>
        <span className={'loadm-snd ' + (load === null ? '' : loadLevel(load))}>Sound {load === null ? '…' : pct(load)}</span>
        <span className={'loadm-ui ' + loadLevel(ui * 2)}>UI {ui > 0 && ui < 0.005 ? '<1%' : pct(ui)}</span>
      </button>
      {open && (
        <div className="loadm-pop" role="dialog" aria-label="Load by track and module">
          <p className="loadm-head">Tracks: <span className="loadm-snd">sound</span></p>
          <ol>
            {measured.map(({ t, load }) => <LoadRow key={t.id} color={t.color} name={trackName(t)} sound={load} most={mostOfTracks} title="Show this track’s instrument" current={t.id === track.id} onClick={() => { onTrack(t.id); setOpen(false); }} />)}
          </ol>
          {measured.length < heard.length && <p className="loadm-note">Measuring{measured.length ? ` ${heard.length - measured.length} more` : ''}…</p>}
          <p className="loadm-head">Heaviest modules{song.tracks.length > 1 ? ` of ${trackName(track)}` : ''}: <span className="loadm-snd">sound</span> + <span className="loadm-ui-k">UI</span></p>
          {!perModule && <p className="loadm-note">Measuring…</p>}
          {perModule && !rows.length && <p className="loadm-note">No modules to measure.</p>}
          <ol>
            {rows.map(x => {
              const d = defOf(byId.get(x.id)!);
              return <LoadRow key={x.id} color={d.color} name={d.name} sound={x.sound} ui={x.ui} most={most} title="Show this module in the rack" onClick={() => { onReveal(x.id); setOpen(false); }} />;
            })}
            {perModule && rackUi > 0 && (
              <li className="loadm-rack" title="The glowing jacks and plugs across the rack">
                <i className="pm-bar" style={{ background: 'var(--ghost)' }} /><b>Jack lights</b>
                <LoadBar sound={0} ui={rackUi / most} />
                <span className="loadm-fig"><span className="loadm-snd">–</span> <span className="loadm-ui-k">{fig(rackUi)}</span></span>
              </li>
            )}
          </ol>
          {sound && <p className="loadm-note">All tracks together: {pct(sound.now)} now, and up to {pct(sound.most)} with every voice sounding.</p>}
          <p className="loadm-note">Sound is measured by rendering each track, and each module, on its own; UI is the time each module's live display takes to redraw, over the last second. UI runs beside the sound, not in it, but when it is high sequencer timing can slip: set Live displays slower in Settings.</p>
          <p className="loadm-note">The lists show rough figures, as when every voice sounds: voices of polyphonic modules rest while they are silent. A module also costs more with more voices, and the browser shares the work with other tabs. Bypassed modules, and tracks that are off or frozen, cost nothing and are left out.</p>
        </div>
      )}
    </div>
  );
}
