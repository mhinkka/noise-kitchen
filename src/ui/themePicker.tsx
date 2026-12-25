// The choice of a theme in Settings: a small picture of each, drawn with its own colours, to click. The app changes at once.
import { cssImage } from '../core/decorations/drawing';
import { MIXED, THEMES, type Theme } from '../core/themes';
import { setSettings, useSettings } from './settings';

/** The app in little: a toolbar, two tracks with clips, and two modules with a cable. Its colours are the theme's, not those of the page it is in. */
function Picture({ theme: { colors: c, decoration } }: { theme: Theme }) {
  const clip = (x: number, y: number, w: number, color: string) => <><rect x={x} y={y} width={w} height={11} rx={2} fill={c.clipBase} /><rect x={x} y={y} width={w} height={11} rx={2} fill={color} fillOpacity={0.6} /></>;
  const panel = (x: number, w: number, color: string) => <><rect x={x} y={51} width={w} height={41} fill={c.panelTop} /><rect x={x} y={51} width={w} height={3} fill={color} /></>;
  return (
    <svg viewBox="0 0 150 96" aria-hidden="true">
      <rect width={150} height={96} fill={c.bg} />
      <rect width={150} height={14} fill={c.bar} />
      <rect x={5} y={4} width={30} height={6} rx={2} fill={c.accent} />
      <rect x={41} y={4} width={13} height={6} rx={2} fill={c.raised} stroke={c.edge} strokeWidth={0.6} />
      <circle cx={44.5} cy={7} r={1.4} fill={c.on} />
      <rect x={122} y={5.5} width={22} height={3} rx={1.5} fill={c.mute} />
      {[17, 31].map(y => <g key={y}><rect y={y} width={150} height={13} fill={c.lane} /><rect y={y} width={36} height={13} fill={c.menu} /><rect x={6} y={y + 5} width={20} height={3} rx={1.5} fill={c.ink} /></g>)}
      <rect y={17} width={2.5} height={13} fill="var(--thm-a)" /><rect y={31} width={2.5} height={13} fill="var(--thm-b)" />
      {clip(40, 18, 56, 'var(--thm-a)')}{clip(66, 32, 70, 'var(--thm-b)')}
      <rect y={47} width={150} height={49} fill={c.rack} />
      {decoration && <image href={cssImage(decoration.corner).slice(5, -2)} x={55} y={49} width={95} height={45.2} />}
      {panel(6, 28, 'var(--thm-a)')}{panel(36, 34, 'var(--thm-b)')}
      <rect x={10} y={58} width={14} height={3} rx={1.5} fill={c.panelInk} />
      <circle cx={20} cy={76} r={8} fill={c.knobCap} stroke={c.knobSkirt} strokeWidth={2} /><path d="M20 76L24 70" stroke="var(--thm-a)" strokeWidth={2} strokeLinecap="round" />
      <rect x={40} y={58} width={26} height={18} fill={c.screen} /><path d="M40 67Q44.3 52 48.7 67T57.3 67T66 67" fill="none" stroke={c.trace} strokeWidth={1.4} />
      <circle cx={46} cy={84} r={4} fill={c.jackHole} stroke={c.jackNutMid} strokeWidth={2} />
    </svg>
  );
}

/** The themes, as a choice of one. */
export function ThemePicker() {
  const { theme } = useSettings();
  return (
    <fieldset className="set-row thm">
      <legend>Theme</legend>
      <p className="empty">How the whole app looks in this browser. Songs and instruments are the same in all of them. Tracks, cables and sections keep their own colours; below you can take those that suit the theme.</p>
      <div className="thm-list">
        {THEMES.map(t => (
          <label key={t.id} className={'thm-card' + (t.id === theme ? ' on' : '')}>
            <input type="radio" name="theme" checked={t.id === theme} onChange={() => setSettings({ theme: t.id })} />
            <Picture theme={t} />
            <b>{t.name}{t === MIXED && <span className="thm-default"> (default)</span>}</b>
            <small>{t.about}</small>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
