// The About dialog, opened from Settings: what the app is, which build is running, where it lives on
// GitHub, and what this browser offers it.
import { useState } from 'react';
import { BUILD, LICENSES, REPO_URL, shortRevision, SITE_URL } from '../buildInfo';
import { isBuiltinType, moduleOrder } from '../modules';
import { PRESETS } from '../presets';
import { EXAMPLE_SONGS } from '../songs';
import { AppIntro } from './appIntro';
import { MarkdownDialog } from './markdownDialog';
import { MIC_TEXT, useMicStatus } from './micPermission';
import { useMidiTrouble } from './midi';
import type { MicStatus } from '../audio/micAccess';
import { FeedbackLink, OutLink } from './outLink';

/** A build time as the reader's own date and time, or 'unknown'. */
function builtAt(iso: string) {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? 'unknown' : d.toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' });
}

/** What this browser supports of what the app uses. */
function browserSupport(mic: MicStatus, noMidi: string | null, sampleRate?: number) {
  const yes = (ok: boolean) => (ok ? 'yes' : 'no');
  return [
    ['Microphone', mic.trouble ?? (mic.permission ? MIC_TEXT[mic.permission] : '…')],
    ['Sample rate', sampleRate ? `${(sampleRate / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 })} kHz` : 'unknown'],
    ['Audio worklets', yes(typeof AudioWorkletNode !== 'undefined')],
    ['Web MIDI', noMidi ?? 'yes'],
  ];
}

/**
 * The About dialog. Its Esc is handled by the Settings dialog it sits over, which closes About first.
 * sampleRate: the audio engine's, shown with what the browser supports.
 */
export function AboutDialog({ onClose, sampleRate }: { onClose(): void; sampleRate?: number }) {
  const builtin = moduleOrder().filter(isBuiltinType).length;
  const mic = useMicStatus(), noMidi = useMidiTrouble();
  const [licenses, setLicenses] = useState(false);
  const rows: [string, React.ReactNode][] = [
    ['Built', builtAt(BUILD.time)],
    ['Revision', BUILD.commit
      ? <OutLink href={`${REPO_URL}/commit/${BUILD.commit}`}><code>{shortRevision()}</code></OutLink>
      : 'unknown'],
    ['Inside', `${builtin} modules, ${PRESETS.length} instruments, ${EXAMPLE_SONGS.length} example songs`],
    ['License', <OutLink key="l" href={`${REPO_URL}/blob/main/LICENSE`}>GNU AGPL 3.0 or later</OutLink>],
  ];

  return (
    <div className="overlay about-overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lib small about" role="dialog" aria-modal="true" aria-labelledby="about-title">
        <header>
          <h2 id="about-title">About</h2>
          <button className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <section className="lib-one">
          <AppIntro />
          <dl className="about-facts">
            {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
          <p className="about-links">
            <OutLink href={SITE_URL}>Open the app on GitHub Pages</OutLink>
            <OutLink href={REPO_URL}>Source code on GitHub</OutLink>
            <FeedbackLink />
          </p>
          <h4>This browser</h4>
          <dl className="about-facts">
            {browserSupport(mic, noMidi, sampleRate).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
          <p className="empty">Noise Kitchen is free software, without any warranty: you may share and change it under its license. What you make with it is yours.</p>
          <p className="empty">Built with React, TypeScript and Vite, the Web Audio API, Web MIDI, CodeMirror and other libraries. MP3 files are made by lamejs, a version of LAME used under the GNU LGPL 3.</p>
          <p className="empty">Noise Kitchen has no server of its own. If you do not use the Assistant, everything stays in this browser: songs, instruments, samples and settings. If you do, your questions, the files you attach, and what it reads of your songs and instruments to answer are sent to Anthropic.</p>
          <div className="about-bar"><button onClick={() => setLicenses(true)}>Licenses…</button><button className="primary" onClick={onClose}>Close</button></div>
        </section>
      </div>
      {licenses && <MarkdownDialog title="Licenses" text={LICENSES} onClose={() => setLicenses(false)} />}
    </div>
  );
}
