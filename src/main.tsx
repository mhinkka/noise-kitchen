import { createRoot } from 'react-dom/client';
import App from './App';
import { Engine } from './audio/Engine';
import { sanitize, tutorialPatch } from './core/patch';
import { getSettings, subscribeSettings } from './ui/settings';
import { registerInstalledModules } from './ui/moduleLibraries';
import { StallWatch } from './audio/stallWatch';
import { bypassScripts, playsScripts } from './core/scriptCode';
import { showNotice } from './ui/notice';
import { installDialogDrag } from './ui/dialogDrag';
import type { Patch } from './core/types';
import './styles/index.css';

interface Hot { data?: { patch?: unknown }; ready?(cb: (d: { patch?: unknown }) => void): void; snapshot?(fn: () => unknown): void }
const hot = (window as unknown as { claude?: { hot?: Hot } }).claude?.hot;
const KEY = 'modsynth.patch.v1';

installDialogDrag();

let current: Patch | null = null;
let saveTimer = 0;
/** Set once a script stalled the audio: from then on the rack is saved with its scripts bypassed. */
let stalled = false;
/** Saves the rack now, its scripts bypassed after a stall. */
const save = (p: Patch) => { try { localStorage.setItem(KEY, JSON.stringify(stalled ? bypassScripts(p) : p)); } catch { /* storage unavailable */ } };
const onChange = (p: Patch) => {
  current = p;
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => save(p), 400);
};
// A change still waiting to be saved is saved as the page goes away (closed, reloaded, or swapped out on a tablet)
addEventListener('pagehide', () => { if (current) { clearTimeout(saveTimer); save(current); } });

/**
 * A script that loops forever blocks the audio thread, and in some browsers the page with it. So the
 * rack is saved at once with its scripts bypassed, without touching the audio engine (which may be
 * stuck), and a notice asks for the app to be opened again (see audio/stallWatch.ts).
 */
function onStall() {
  if (stalled || !current || !playsScripts(current)) return;
  stalled = true;
  save(current);
  showNotice('A script stopped the audio, maybe by looping forever. Close this tab and open the app again (reloading may not work while the script is stuck). The scripts will be bypassed, so you can fix the code.');
}

function stored(): Patch | null {
  try { const s = localStorage.getItem(KEY); return s ? sanitize(JSON.parse(s)) : null; } catch { return null; }
}

function start(data: { patch?: unknown } = {}) {
  registerInstalledModules(); // before the saved rack is read, so its modules from libraries are known
  const initial = sanitize(data?.patch) ?? stored() ?? tutorialPatch(true);
  hot?.snapshot?.(() => ({ patch: current }));
  const engine = new Engine(); // created once, outside React rendering
  // Restarting a lagging output is a setting
  const steady = () => { if (engine.outputDelay) engine.outputDelay.auto = getSettings().steadyAudio; };
  steady();
  subscribeSettings(steady);
  // A rack paused before a reload stays paused
  if (getSettings().paused) engine.setOn(false);
  new StallWatch(() => engine.ctx, onStall);
  createRoot(document.getElementById('root')!).render(<App engine={engine} initial={initial} onChange={onChange} />);
}

if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
