// Install in Settings: the app as an app of its own on this device, and whether it opens without a network.
import { offlineApp, useOfflineApp, type OfflineState } from './offlineApp';

/** Whether the app opens without a network, in words. */
const COPY_TEXT: Record<OfflineState['copy'], string> = {
  none: '',
  making: 'Keeping a copy that opens without a network…',
  ready: 'This browser keeps a copy of the app, so it also opens without a network. With one, you always get the newest version. The assistant needs a network.',
  failed: 'This browser did not keep a copy of the app, so it needs a network to open.',
};

/** The row; nothing where neither can be had, as in the artifact on claude.ai. */
export function InstallRow() {
  const { copy, install } = useOfflineApp();
  if (copy === 'none' && install === 'none') return null;
  return (
    <fieldset className="set-row">
      <legend>Install</legend>
      <p className="empty">{install === 'done'
        ? 'Noise Kitchen is installed on this device, with an icon and a window of its own.'
        : 'Noise Kitchen can be an app of its own on this device, with an icon and a window without the browser’s bars. Songs you made in this browser are there too, but not on an iPhone or iPad: take them along with a backup.'}</p>
      {install === 'offered' && <div className="filebtns"><button onClick={() => void offlineApp.install()}>Install Noise Kitchen…</button></div>}
      {install === 'none' && <p className="empty">Look for Install or Add to Home Screen in the browser’s menu, or under Share on an iPhone or iPad. Not every browser has it.</p>}
      {copy !== 'none' && <p className="empty" role="status">{COPY_TEXT[copy]}</p>}
    </fieldset>
  );
}
