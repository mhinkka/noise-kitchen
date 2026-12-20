import { createRoot } from 'react-dom/client';
import App from './App';
import { Engine } from './audio/Engine';
import { tutorialPatch } from './core/patch';
import { restoreSong, songFromPatch, type Song } from './core/song';
import { getSettings, subscribeSettings } from './ui/settings';
import { registerInstalledModules } from './ui/moduleLibraries';
import { StallWatch } from './audio/stallWatch';
import { playsScripts } from './core/scriptCode';
import { showNotice } from './ui/notice';
import { installDialogDrag } from './ui/dialogDrag';
import { SongStore, withOldName } from './ui/songStore';
import './styles/index.css';

/** What is carried over a hot reload: the song, or the rack of a version before songs. */
interface HotData { song?: unknown; patch?: unknown }
interface Hot { data?: HotData; ready?(cb: (d: HotData) => void): void; snapshot?(fn: () => unknown): void }
const hot = (window as unknown as { claude?: { hot?: Hot } }).claude?.hot;

installDialogDrag();

const store = new SongStore();
const onChange = (s: Song) => store.changed(s);
/** Set once a script stalled the audio. */
let stalled = false;
// A change still waiting to be saved is saved as the page goes away (closed, reloaded, or swapped out on a tablet)
addEventListener('pagehide', () => store.flush());

/**
 * A script that loops forever blocks the audio thread, and in some browsers the page with it. So the
 * song is saved at once with its scripts bypassed, without touching the audio engine (which may be
 * stuck), and a notice asks for the app to be opened again (see audio/stallWatch.ts).
 */
function onStall() {
  if (stalled || !store.current?.tracks.some(t => !t.off && playsScripts(t.instrument))) return;
  stalled = true;
  store.bypassScripts();
  showNotice('A script stopped the audio, maybe by looping forever. Close this tab and open the app again (reloading may not work while the script is stuck). The scripts will be bypassed, so you can fix the code.');
}

function start(data: HotData = {}) {
  registerInstalledModules(); // before the saved song is read, so its modules from libraries are known
  const initial = restoreSong(data?.song, data?.patch) ?? store.load() ?? songFromPatch(withOldName(tutorialPatch(true)));
  hot?.snapshot?.(() => ({ song: store.current }));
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
