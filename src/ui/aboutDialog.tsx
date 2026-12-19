// The About dialog, opened from Settings: what the app is, which build is running, where it lives on
// GitHub, and what this browser offers it.
import { BUILD, REPO_URL, shortRevision, SITE_URL } from '../buildInfo';
import { isBuiltinType, moduleOrder } from '../modules';
import { PRESETS } from '../presets';
import { Logo } from './logo';
import { MIC_TEXT, useMicPermission, type MicPermission } from './micPermission';

/** A build time as the reader's own date and time, or 'unknown'. */
function builtAt(iso: string) {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? 'unknown' : d.toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' });
}

/** What this browser supports of what the app uses. */
function browserSupport(mic: MicPermission | null, sampleRate?: number) {
  const yes = (ok: boolean) => (ok ? 'yes' : 'no');
  return [
    ['Microphone', mic ? MIC_TEXT[mic] : '…'],
    ['Sample rate', sampleRate ? `${(sampleRate / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 })} kHz` : 'unknown'],
    ['Audio worklets', yes(typeof AudioWorkletNode !== 'undefined')],
    ['Web MIDI', yes(typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator)],
  ];
}

/** A link that opens in a new tab. */
const Out = ({ href, children }: { href: string; children: React.ReactNode }) =>
  <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;

/**
 * The About dialog. Its Esc is handled by the Settings dialog it sits over, which closes About first.
 * sampleRate: the audio engine's, shown with what the browser supports.
 */
export function AboutDialog({ onClose, sampleRate }: { onClose(): void; sampleRate?: number }) {
  const builtin = moduleOrder().filter(isBuiltinType).length;
  const mic = useMicPermission();
  const rows: [string, React.ReactNode][] = [
    ['Built', builtAt(BUILD.time)],
    ['Revision', BUILD.commit
      ? <Out href={`${REPO_URL}/commit/${BUILD.commit}`}><code>{shortRevision()}</code></Out>
      : 'unknown'],
    ['Inside', `${builtin} modules, ${PRESETS.length} presets`],
    ['License', <Out key="l" href={`${REPO_URL}/blob/main/LICENSE`}>Apache 2.0</Out>],
  ];

  return (
    <div className="overlay about-overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lib small about" role="dialog" aria-modal="true" aria-labelledby="about-title">
        <header>
          <h2 id="about-title">About</h2>
          <button className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <section className="lib-one">
          <div className="about-head">
            <Logo height={96} />
            <div>
              <h3>Noise Kitchen</h3>
              <p className="empty">A modular synthesizer in your browser. Connect oscillators, filters, envelopes, sequencers and effects with patch cables, play, listen and experiment.</p>
            </div>
          </div>
          <dl className="about-facts">
            {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
          <p className="about-links">
            <Out href={SITE_URL}>Open the app on GitHub Pages</Out>
            <Out href={REPO_URL}>Source code on GitHub</Out>
            <Out href={`${REPO_URL}/issues`}>Report a problem or suggest an idea</Out>
          </p>
          <h4>This browser</h4>
          <dl className="about-facts">
            {browserSupport(mic, sampleRate).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
          <p className="empty">Built with React, TypeScript and Vite, the Web Audio API, Web MIDI, CodeMirror and lamejs. Everything runs in this page: instruments, samples and settings stay in this browser.</p>
          <div className="about-bar"><button className="primary" onClick={onClose}>Close</button></div>
        </section>
      </div>
    </div>
  );
}
