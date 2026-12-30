// The Settings dialog, opened by the cog in the toolbar, in tabs: General (with how the page behaves), Devices (audio, microphone, MIDI), Toolbars, Colors and Assistant.
// Every change applies at once and is kept in this browser.
import { useEffect, useState } from 'react';
import type { OutputDelay } from '../audio/outputDelay';
import { AboutDialog } from './aboutDialog';
import { AssistantSettings } from './ai/assistantSettings';
import { AudioDetails, LagNow } from './audioDetails';
import { BackupRow } from './backupRow';
import { InstallRow } from './installRow';
import type { Song } from '../core/song';
import { CablePaletteEditor, ModuleColorEditor, SectionPaletteEditor, TrackPaletteEditor, type Recolor } from './paletteEditor';
import { themeOf } from '../core/themes';
import { ThemePicker } from './themePicker';
import { Choice, Toggle } from './settingRows';
import { MidiSettings } from './midiSettings';
import { canSizeControls } from './controlSize';
import { ResizeGrip } from './dialogResize';
import { ToolbarSettings } from './toolbarSettings';
import { NewKitSettings } from './newKitSettings';
import { Tabs, tabPanelProps, type TabDef } from './tabs';
import { CABLE_SAGS, CONTROL_SIZES, setSettings, TAKE_SHIFTS, TIP_DELAYS, UI_RATES, useSettings, type UiRate } from './settings';

/**
 * Buttons for sound that is late or still playing after it was stopped: start the audio afresh, or,
 * when that is not enough, reload the whole app (the rack is kept: it is saved as the page goes away).
 */
function RestartAudio({ delay }: { delay: OutputDelay }) {
  const [restarting, setRestarting] = useState(false);
  return (
    <p className="set-delay">
      <span>Sound late, or still playing after you stopped it? Start the audio afresh. If that does not help, reload the app: the rack is kept, undo history is not. <LagNow delay={delay} /></span>
      <span className="set-delay-btns">
        <button disabled={restarting} onClick={() => { setRestarting(true); void delay.restart().finally(() => setRestarting(false)); }}>
          {restarting ? 'Restarting…' : 'Restart audio now'}
        </button>
        <button onClick={() => location.reload()}>Reload app</button>
      </span>
    </p>
  );
}

/** Gives the controls another size, with the choice kept in sight as the dialog changes with it. */
function sizeControls(size: number) {
  setSettings({ controlSize: size });
  requestAnimationFrame(() => {
    // Only the page of the dialog moves: scrollIntoView would also move the dialog's own box, which cannot be scrolled back
    const at = document.activeElement?.closest('label'), page = at?.closest('.lib-one');
    if (at && page) page.scrollTop += (at.getBoundingClientRect().top - page.getBoundingClientRect().top - page.getBoundingClientRect().height / 2) / size;
  });
}

/** The tabs of Settings. */
type Tab = 'general' | 'devices' | 'toolbars' | 'colors' | 'assistant';
const TABS: readonly TabDef<Tab>[] = [
  { id: 'general', label: 'General' }, { id: 'devices', label: 'Devices' },
  { id: 'toolbars', label: 'Toolbars' }, { id: 'colors', label: 'Colors' }, { id: 'assistant', label: 'Assistant' },
];

/**
 * The Settings dialog, opening on General, with About behind a button in its header. delay: the engine's output delay watch,
 * for its restart button; sampleRate: the engine's, for About; song, onRecolor: the song at hand, and giving all its cables, tracks or sections the colours chosen; onWelcome, onSamples: open the Welcome dialog or the samples window in its place.
 */
export function SettingsDialog({ song, onRecolor, onClose, onWelcome, onSamples, delay, sampleRate }: { song: Song; onRecolor: Recolor; onClose(): void; onWelcome(): void; onSamples(): void; delay?: OutputDelay | null; sampleRate?: number }) {
  const s = useSettings();
  const [about, setAbout] = useState(false);
  const [tab, setTab] = useState<Tab>('general');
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
          <button className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <Tabs<Tab> tabs={TABS} value={tab} onChange={setTab} idBase="settings" label="Settings" />
        <section className="lib-one" {...tabPanelProps('settings', tab)}>
          {tab === 'general' && <>
            <div className="set-row set-general">
              <p className="set-btn-row"><button className="about-btn" onClick={onWelcome}>Welcome…</button>
                <span className="empty">The first steps again: an example song or instrument to start from, and how to connect a MIDI keyboard.</span></p>
              <p className="set-btn-row"><button className="about-btn" onClick={() => setAbout(true)}>About Noise Kitchen…</button>
                <span className="empty">When the app was built, its source code, what this browser supports, and the licenses of the libraries it uses.</span></p>
              <p className="set-btn-row"><button className="about-btn" onClick={onSamples}>Samples…</button>
                <span className="empty">All samples and recordings in this browser: hear, rename, sort into categories and delete them.</span></p>
            </div>
            <InstallRow />
            <BackupRow />
            {canSizeControls() ? <Choice label="Size of controls" value={s.controlSize} options={CONTROL_SIZES} onChange={sizeControls}
              help="How large the buttons, menus, dialogs, toolbars, palettes, track heads and the mixer are. Smaller ones leave more room for the music, and suit a mouse or a pen; larger ones are easier to hit with a finger. The timeline, the editors and the rack have a zoom of their own." />
              : <p className="empty">This browser is too old to change the size of the controls. A newer version of it can.</p>}
            <Choice label="Tooltips" value={s.tipDelay} options={TIP_DELAYS} onChange={v => setSettings({ tipDelay: v })}
              help="How soon help appears when the mouse rests on a knob, jack or menu entry. Keyboard focus and taps on jacks still show it." />
            <Choice label="Cables" value={s.cableSag} options={CABLE_SAGS} onChange={v => setSettings({ cableSag: v })}
              help="How far cables droop between jacks. Tight cables hide less of the panels." />
            <Toggle label="Show the CPU meter" value={s.showCpu} onChange={v => setSettings({ showCpu: v })}
              help="How much of the computer's audio budget the song uses, in the toolbar. Hidden, it also stops measuring." />
            <Choice<UiRate> label="Live displays" value={s.uiRate} options={UI_RATES} onChange={v => setSettings({ uiRate: v })}
              help="How often scopes, level meters, step lights, glowing jacks and jack readings are redrawn. Slower leaves more of the computer for the sound, which helps on tablets and big racks. The sound itself is not affected." />
            <NewKitSettings />
            <p className="empty">Settings are kept in this browser and apply to every song and instrument.</p>
          </>}
          {tab === 'devices' && <>
            <MidiSettings />
            <Toggle label="Keep the sound in time" value={s.steadyAudio} onChange={v => setSettings({ steadyAudio: v })}
              help="Some tablets let the sound fall behind the keys. When the delay has clearly grown, a message says so; if it stays behind, press Restart audio now below. On an iPad or iPhone it is also started afresh at your first tap after the app opens, or after you lock it or switch apps." />
            {delay && <RestartAudio delay={delay} />}
            {delay && <AudioDetails delay={delay} />}
            <Choice label="Microphone takes" value={s.takeShift} options={TAKE_SHIFTS} onChange={v => setSettings({ takeShift: v })}
              help="Where a recording from the microphone is put. The app takes off the delays the browser reports; if your takes still land late, put them earlier here. Record a few claps on the beat with the metronome to find the right amount." />
          </>}
          {tab === 'toolbars' && <ToolbarSettings />}
          {tab === 'colors' && <>
            <ThemePicker />
            {themeOf(s.theme).decoration && <Toggle label="Decorations" value={s.decorations} onChange={v => setSettings({ decorations: v })}
              help="The pictures of this theme, behind the rack and in the empty space of the tracks. They stand still, and never lie under text or on a module." />}
            <Toggle label="Theme colours for everything" value={s.themeEverywhere} onChange={v => setSettings({ themeEverywhere: v })}
              help="Gives the colours of the theme to all modules, cables, tracks and sections, now and whenever you choose another theme. They take the place of the colours chosen below. Undo gives those of the song back. A song you open later keeps its own colours." />
            <ModuleColorEditor />
            <CablePaletteEditor song={song} onRecolor={onRecolor} />
            <TrackPaletteEditor song={song} onRecolor={onRecolor} />
            <SectionPaletteEditor song={song} onRecolor={onRecolor} />
          </>}
          {tab === 'assistant' && <AssistantSettings />}
        </section>
        <ResizeGrip />
      </div>
      {about && <AboutDialog onClose={() => setAbout(false)} sampleRate={sampleRate} />}
    </div>
  );
}
