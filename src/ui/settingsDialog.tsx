// The Settings dialog, opened by the cog in the toolbar. Every change applies at once and is kept in this browser.
import { useEffect, useState } from 'react';
import type { OutputDelay } from '../audio/outputDelay';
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

/** The sound's delay to the speakers, read every second, and a button that restarts the audio output. */
function DelayReadout({ delay }: { delay: OutputDelay }) {
  const [now, setNow] = useState({ current: delay.current, baseline: delay.baseline });
  const [restarting, setRestarting] = useState(false);
  useEffect(() => {
    const t = window.setInterval(() => setNow({ current: delay.current, baseline: delay.baseline }), 1000);
    return () => clearInterval(t);
  }, [delay]);
  const ms = (s: number | null) => (s === null ? '–' : `${Math.round(s * 1000)} ms`);
  return (
    <p className="set-delay">
      <span>Delay to the speakers now: <b>{now.current === null ? 'not reported by this browser' : ms(now.current)}</b>
        {now.baseline !== null && <> (best since the audio started: {ms(now.baseline)})</>}</span>
      <button disabled={restarting} onClick={() => { setRestarting(true); void delay.restart().finally(() => setRestarting(false)); }}>
        {restarting ? 'Restarting…' : 'Restart audio now'}
      </button>
    </p>
  );
}

/** The Settings dialog. delay: the engine's output delay watch, for its reading and restart button. */
export function SettingsDialog({ onClose, delay }: { onClose(): void; delay?: OutputDelay | null }) {
  const s = useSettings();
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [onClose]);

  return (
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lib small" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <header>
          <h2 id="settings-title">Settings</h2>
          <button className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <section className="lib-one">
          <Choice<UiRate> label="Live displays" value={s.uiRate} options={UI_RATES} onChange={v => setSettings({ uiRate: v })}
            help="How often scopes, level meters, step lights, glowing jacks and jack readings are redrawn. Slower leaves more of the computer for the sound, which helps on tablets and big racks. The sound itself is not affected." />
          <Toggle label="Show the patching guide" value={s.showGuide} onChange={v => setSettings({ showGuide: v })}
            help="The step-by-step guide beside the rack." />
          <Toggle label="Show the CPU meter" value={s.showCpu} onChange={v => setSettings({ showCpu: v })}
            help="How much of the computer's audio budget the rack uses, in the toolbar. Hidden, it also stops measuring." />
          <Toggle label="Keep the sound in time" value={s.steadyAudio} onChange={v => setSettings({ steadyAudio: v })}
            help="Some tablets let the sound fall further and further behind the keys the longer the page is open. When the delay has clearly grown, the audio output is restarted, with a moment's silence, to bring it back in time." />
          {delay && <DelayReadout delay={delay} />}
          <Choice label="Tooltips" value={s.tipDelay} options={TIP_DELAYS} onChange={v => setSettings({ tipDelay: v })}
            help="How soon help appears when the mouse rests on a knob, jack or menu entry. Keyboard focus and taps on jacks still show it." />
          <Choice label="Cables" value={s.cableSag} options={CABLE_SAGS} onChange={v => setSettings({ cableSag: v })}
            help="How far cables droop between jacks. Tight cables hide less of the panels." />
          <p className="empty">Settings are kept in this browser and apply to every instrument.</p>
        </section>
      </div>
    </div>
  );
}
