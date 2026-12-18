import { createRoot } from 'react-dom/client';
import App from './App';
import { Engine } from './audio/Engine';
import { sanitize, tutorialPatch } from './core/patch';
import { getSettings, subscribeSettings } from './ui/settings';
import type { Patch } from './core/types';
import './styles.css';

interface Hot { data?: { patch?: unknown }; ready?(cb: (d: { patch?: unknown }) => void): void; snapshot?(fn: () => unknown): void }
const hot = (window as unknown as { claude?: { hot?: Hot } }).claude?.hot;
const KEY = 'modsynth.patch.v1';

let current: Patch | null = null;
let saveTimer = 0;
const onChange = (p: Patch) => {
  current = p;
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage unavailable */ } }, 400);
};

function stored(): Patch | null {
  try { const s = localStorage.getItem(KEY); return s ? sanitize(JSON.parse(s)) : null; } catch { return null; }
}

function start(data: { patch?: unknown } = {}) {
  const initial = sanitize(data?.patch) ?? stored() ?? tutorialPatch(true);
  hot?.snapshot?.(() => ({ patch: current }));
  const engine = new Engine(); // created once, outside React rendering
  // Restarting a lagging output is a setting
  const steady = () => { if (engine.outputDelay) engine.outputDelay.auto = getSettings().steadyAudio; };
  steady();
  subscribeSettings(steady);
  createRoot(document.getElementById('root')!).render(<App engine={engine} initial={initial} onChange={onChange} />);
}

if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
