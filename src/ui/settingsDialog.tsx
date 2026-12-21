// The Settings dialog, opened by the cog in the toolbar. Every change applies at once and is kept in this browser.
import { useEffect, useState } from 'react';
import type { OutputDelay } from '../audio/outputDelay';
import { AboutDialog } from './aboutDialog';
import { AudioDetails } from './audioDetails';
import { CablePaletteEditor } from './paletteEditor';
import { ResizeGrip } from './dialogResize';
import { CABLE_SAGS, setSettings, TIP_DELAYS, UI_RATES, useSettings, type UiRate } from './settings';

/** One choice among a few, as a row of options. */
function Choice<T extends string | number>({ label, help, value, options, onChange }: {
  label: string; help: string; value: T; options: { id: T; label: string }[]; onChange(v: T): void;
}) {
  return (
    <fieldset className="set-row">
      <legend>{label}</legend>
      <p className="empty">{help}</p>
      <div className="set-opts">
        {options.map(o => (
          <label key={String(o.id)} className={o.id === value ? 'on' : undefined}>
            <input type="radio" name={label} checked={o.id === value} onChange={() => onChange(o.id)} />{o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** A setting that is on or off. */
function Toggle({ label, help, value, onChange }: { label: string; help: string; value: boolean; onChange(v: boolean): void }) {
  return (
    <label className="set-row set-check">
      <input type="checkbox" checked={value} onChange={e => onChange(e.target.checked)} />
      <span><b>{label}</b><span className="empty">{help}</span></span>
    </label>
  );
}

/**
 * Buttons for sound that is late or still playing after it was stopped: start the audio afresh, or,
 * when that is not enough, reload the whole app (the rack is kept: it is saved as the page goes away).
 */
function RestartAudio({ delay }: { delay: OutputDelay }) {
  const [restarting, setRestarting] = useState(false);
  return (
    <p className="set-delay">
      <span>Sound late, or still playing after you stopped it? Start the audio afresh. If that does not help, reload the app: the rack is kept, undo history is not.</span>
      <span className="set-delay-btns">
        <button disabled={restarting} onClick={() => { setRestarting(true); void delay.restart().finally(() => setRestarting(false)); }}>
          {restarting ? 'Restarting…' : 'Restart audio now'}
        </button>
        <button onClick={() => location.reload()}>Reload app</button>
      </span>
    </p>
  );
}

/**
 * The Settings dialog, with About behind a button in its header. delay: the engine's output delay watch,
 * for its restart button; sampleRate: the engine's, for About; onWelcome: opens the Welcome dialog in its place.
 */
export function SettingsDialog({ onClose, onWelcome, delay, sampleRate }: { onClose(): void; onWelcome(): void; delay?: OutputDelay | null; sampleRate?: number }) {
  const s = useSettings();
  const [about, setAbout] = useState(false);
  useEffect(() => {
    // Esc closes About first, then Settings
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (about) setAbout(false); else onClose(); } };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [onClose, about]);

  return (
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lib small" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <header>
          <h2 id="settings-title">Settings</h2>
          <span className="head-actions">
            <button className="about-btn" onClick={onWelcome}>Welcome…</button>
            <button className="about-btn" onClick={() => setAbout(true)}>About Noise Kitchen…</button>
            <button className="close" onClick={onClose} aria-label="Close">×</button>
          </span>
        </header>
        <section className="lib-one">
          <Choice<UiRate> label="Live displays" value={s.uiRate} options={UI_RATES} onChange={v => setSettings({ uiRate: v })}
            help="How often scopes, level meters, step lights, glowing jacks and jack readings are redrawn. Slower leaves more of the computer for the sound, which helps on tablets and big racks. The sound itself is not affected." />
          <Toggle label="Show the patching guide" value={s.showGuide} onChange={v => setSettings({ showGuide: v })}
            help="The step-by-step guide beside the rack." />
          <Toggle label="Show the CPU meter" value={s.showCpu} onChange={v => setSettings({ showCpu: v })}
            help="How much of the computer's audio budget the rack uses, in the toolbar. Hidden, it also stops measuring." />
          <Toggle label="Keep the sound in time" value={s.steadyAudio} onChange={v => setSettings({ steadyAudio: v })}
            help="Some tablets let the sound fall behind the keys. When the delay has clearly grown, a message says so; if it stays behind, press Restart audio now below. On an iPad or iPhone it is also started afresh at your first tap after the app opens, or after you lock it or switch apps." />
          {delay && <RestartAudio delay={delay} />}
          {delay && <AudioDetails delay={delay} />}
          <Choice label="Tooltips" value={s.tipDelay} options={TIP_DELAYS} onChange={v => setSettings({ tipDelay: v })}
            help="How soon help appears when the mouse rests on a knob, jack or menu entry. Keyboard focus and taps on jacks still show it." />
          <Choice label="Cables" value={s.cableSag} options={CABLE_SAGS} onChange={v => setSettings({ cableSag: v })}
            help="How far cables droop between jacks. Tight cables hide less of the panels." />
          <CablePaletteEditor />
          <p className="empty">Settings are kept in this browser and apply to every instrument.</p>
        </section>
        <ResizeGrip />
      </div>
      {about && <AboutDialog onClose={() => setAbout(false)} sampleRate={sampleRate} />}
    </div>
  );
}
