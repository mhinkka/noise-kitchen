import { createRoot } from 'react-dom/client';
import { claudePlan } from './ui/ai/claudePlan';
import { LiveOutputContext } from './ui/samples/samplePreview';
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
import { saveFile } from './ui/download';
import { fileName } from './ui/fileTab';
import { songToFile } from './ui/songLibrary';
import { songName } from './core/songShare';
import { addressAsks } from './ui/openedAddress';
import { WelcomeState } from './ui/welcomeState';
import { reopened } from './ui/songLibrary';
import { SongStore, withOldName } from './ui/songStore';
import { backups } from './ui/backup';
import { savedLists } from './ui/savedLists';
import { keepPlace } from './ui/keptPlace';
import { viewMemory } from './ui/viewMemory';
import { undoLog } from './ui/undoLog';
import { offlineApp } from './ui/offlineApp';
import { HAS_WORKER } from './buildInfo';
import './styles/index.css';
import { startModuleColors } from './ui/moduleColors';
import { startThemes } from './ui/themes';
import { startControlSize } from './ui/controlSize';
import { keepScaleOnFocus } from './ui/focusZoom';

/** What is carried over a hot reload: the song, or the rack of a version before songs. */
interface HotData { song?: unknown; patch?: unknown }
interface Hot { data?: HotData; ready?(cb: (d: HotData) => void): void; snapshot?(fn: () => unknown): void }
const hot = (window as unknown as { claude?: { hot?: Hot } }).claude?.hot;

startModuleColors();
startThemes();
startControlSize();
keepScaleOnFocus();
installDialogDrag();
// Before anything slow, as the browser offers to install the app only once
offlineApp.start(HAS_WORKER);

/** Takes away the notice that the song is not kept, while there is one. */
let keptAgain: (() => void) | undefined;
const store = new SongStore(kept => {
  keptAgain?.();
  keptAgain = kept ? undefined : showNotice('This browser has no room for the song, so your latest changes are lost when the page closes. Export the song as a file to keep it.', {
    label: 'Export song',
    run: () => { const s = store.current; if (s) void songToFile(s).then(text => saveFile(fileName(songName(s), 'song'), text, 'application/json')).catch(() => {}); },
  });
});
const onChange = (s: Song) => { store.changed(s); undoLog.changed(s); };
/** Set once a script stalled the audio. */
let stalled = false;
// A change still waiting to be saved is saved as the page goes away (closed, reloaded, or swapped out on a tablet)
addEventListener('pagehide', () => { store.flush(); void undoLog.flush(); savedLists.leave(); viewMemory.leave(); });
// Another tab may have saved something while this one was asleep
addEventListener('visibilitychange', () => { if (document.hidden) void undoLog.flush(); else void savedLists.refresh(); }); // hidden, a tablet may close it with no further word
/** Takes away the notice that saved things are not kept, while there is one. */
let listsAgain: (() => void) | undefined;
savedLists.onLost = lost => {
  listsAgain?.();
  listsAgain = lost ? showNotice('This browser would not store your saved songs and instruments, so the latest changes to them last only until the page is closed. Export what you want to keep as files.') : undefined;
};
backups.watch(store);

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

async function start(data: HotData = {}) {
  await savedLists.open(); // before anything reads what is saved
  if (savedLists.unread) showNotice('This browser could not open your saved songs and instruments just now. They are not deleted: reload the page to try again.');
  registerInstalledModules(); // before the saved song is read, so its modules from libraries are known
  const kept = restoreSong(data?.song, data?.patch) ?? store.load();
  const { song: initial, undo } = await undoLog.open(kept ?? reopened(songFromPatch(withOldName(tutorialPatch(true)), getSettings().trackPalette)), store.own);
  const welcome = new WelcomeState();
  const greet = welcome.due(!kept, addressAsks());
  hot?.snapshot?.(() => ({ song: store.current }));
  const engine = new Engine(); // created once, outside React rendering
  keepPlace(engine.transport, viewMemory, initial, () => store.current ?? initial);
  // Restarting a lagging output is a setting
  const steady = () => { if (engine.outputDelay) engine.outputDelay.auto = getSettings().steadyAudio; };
  steady();
  subscribeSettings(steady);
  // A rack paused before a reload stays paused
  if (getSettings().paused) engine.setOn(false);
  new StallWatch(() => engine.ctx, onStall);
  // On claude.ai, the assistant may use the user's Claude plan: found out after the app is shown, never in its way (decision 55)
  void claudePlan.start();
  createRoot(document.getElementById('root')!).render(<LiveOutputContext.Provider value={engine.liveOutput}><App engine={engine} initial={initial} undoSteps={undo} onChange={onChange} greet={greet} onGreeted={() => welcome.seen()} /></LiveOutputContext.Provider>);
}

if (hot?.ready) hot.ready(d => void start(d)); else void start(hot?.data ?? {});
