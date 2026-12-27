// The palette editors in Settings: the colours that new cables, and new tracks, take in turn, and those of the sections of a song, each one changeable with
// the browser's colour picker, plus adding, removing, taking those of the theme, going back to the default colours, and giving them to all there is in the
// song. And the colours of the families of modules, from which those of the modules are worked out.
import { withPalette, type Colored } from '../core/applyPalette';
import { cableColorName, MAX_PALETTE, MIN_PALETTE, newPaletteColor } from '../core/cableOps';
import { CABLE_COLORS, SECTION_COLORS } from '../core/cableColors';
import { chosenGroupColor, COLORED_GROUPS, ownGroupColor } from '../core/moduleGroups';
import { SECTION_NAMES } from '../core/sections';
import type { Song } from '../core/song';
import { setSettings, useSettings } from './settings';
import { useTheme } from './themes';

/** Gives everything of a kind in the song the colours of a palette. */
export type Recolor = (what: Colored, palette: readonly string[]) => void;
/** What the editors of palettes get: the song at hand, and what recolours it. */
interface OfSong { song: Song; onRecolor: Recolor }

/** The colours of new cables. */
export const CablePaletteEditor = (of: OfSong) => (
  <PaletteEditor {...of} what="cables" title="Cable colours" noun="Cable" palette={useSettings().cablePalette} set={p => setSettings({ cablePalette: p })} ofTheme={useTheme().palettes.cables}
    help="The colours new cables take in turn, and that a click on a cable steps through. Click a colour to change it. Cables already in the song keep their colours until you press Apply to all cables." />
);

/** The colours of new tracks. */
export const TrackPaletteEditor = (of: OfSong) => (
  <PaletteEditor {...of} what="tracks" title="Track colours" noun="Track" palette={useSettings().trackPalette} set={p => setSettings({ trackPalette: p })} ofTheme={useTheme().palettes.cables}
    help="The colours new tracks take in turn, and that the menu of a track (⋯) offers. Click a colour to change it. Tracks already in the song keep their colours until you press Apply to all tracks." />
);

/** The colours of the sections of a song. */
export const SectionPaletteEditor = (of: OfSong) => (
  <PaletteEditor {...of} what="sections" title="Section colours" noun="Section" palette={useSettings().sectionPalette} set={p => setSettings({ sectionPalette: p })} ofTheme={useTheme().palettes.sections} defaults={SECTION_COLORS}
    help={`The colours the parts of a song take by their names: ${SECTION_NAMES.join(', ')}, in this order, and any of them for other names. The menu of a section offers them too. Click a colour to change it, and the sections that take it change along; those you gave a colour keep it until you press Apply to all sections, which counts for the scenes of the launch grid too.`} />
);

/** Whether two palettes are the same. */
const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((c, i) => c === b[i]);

/** A palette as a row of colour swatches, each a colour picker with a remove button. noun: what the colours are for; defaults: the colours it starts with; ofTheme: those the theme in use
    suggests, offered where they are others; what: what of the song they can be given to. */
function PaletteEditor({ song, onRecolor, what, title, noun, help, palette, set, ofTheme, defaults = CABLE_COLORS }: OfSong & { what: Colored; title: string; noun: string; help: string; palette: readonly string[]; set(p: string[]): void; ofTheme: readonly string[]; defaults?: readonly string[] }) {
  const fits = withPalette(song, what, palette, true) === song;
  return (
    <fieldset className="set-row">
      <legend>{title}</legend>
      <p className="empty">{help}</p>
      <div className="palette">
        {palette.map((c, i) => (
          <span key={i} className="pal-item">
            <Swatch color={c} label={`${noun} colour ${i + 1}, ${cableColorName(c)}`} title={`${cableColorName(c)}: click to change`} onChange={v => {
              // A colour already in the palette would come up twice as often, and clicking a cable stop there: keep each colour once
              if (!palette.some((x, j) => j !== i && x === v)) set(palette.map((x, j) => (j === i ? v : x)));
            }} />
            <button className="pal-del" disabled={palette.length <= MIN_PALETTE} aria-label={`Remove ${cableColorName(c)}`}
              title={palette.length <= MIN_PALETTE ? 'At least one colour is needed' : 'Remove this colour'}
              onClick={() => set(palette.filter((_, j) => j !== i))}>×</button>
          </span>
        ))}
        <button className="pal-add" disabled={palette.length >= MAX_PALETTE} onClick={() => set([...palette, newPaletteColor(palette, defaults)])}
          title={palette.length >= MAX_PALETTE ? `At most ${MAX_PALETTE} colours` : 'Add a colour'}>+ Add</button>
        {!same(ofTheme, defaults) && <button className="pal-reset" disabled={same(palette, ofTheme)} onClick={() => set([...ofTheme])}
          title="Take the colours that suit the theme in use, in place of these">Colours of the theme</button>}
        <button className="pal-reset" disabled={same(palette, defaults)} onClick={() => set([...defaults])}>Default colours</button>
        <button className="pal-reset" disabled={fits} onClick={() => onRecolor(what, palette)}
          title={fits ? (what === 'sections' ? 'All sections in the song take these colours by themselves, by their names' : `All ${what} in the song have these colours`) : `Gives all ${what} already in the song these colours. Undo takes it back.`}>Apply to all {what}</button>
      </div>
    </fieldset>
  );
}

/** A colour that opens the browser's colour picker. */
const Swatch = ({ color, label, title, onChange }: { color: string; label: string; title: string; onChange(color: string): void }) => (
  <label className="pal-swatch" style={{ background: color }} title={title}><input type="color" value={color} aria-label={label} onChange={e => onChange(e.target.value.toLowerCase())} /></label>
);

/** The colours of the families of modules. They are not kept in songs, so every module follows at once. */
export function ModuleColorEditor() {
  const { moduleColors: chosen, oneModuleColor: one, moduleColor } = useSettings(), set = (moduleColors: Record<string, string>) => setSettings({ moduleColors });
  return (
    <fieldset className="set-row">
      <legend>Module colours</legend>
      <div className="set-opts">
        {[false, true].map(v => <label key={String(v)} className={one === v ? 'on' : ''}><input type="radio" name="module-colors" checked={one === v} onChange={() => setSettings({ oneModuleColor: v })} />{v ? 'One colour for all' : 'By category'}</label>)}
      </div>
      <p className="empty">{one ? 'All modules have this colour, in every instrument. Click it to change it. The colours of the categories are kept for when you go back.'
        : 'One for each category of modules. Click a colour to change it, and all its modules change at once, in every instrument: each keeps its own slightly different shade of it.'}</p>
      {one ? <div className="palette"><Swatch color={moduleColor} label="Colour of all modules" title="Click to change" onChange={c => setSettings({ moduleColor: c })} /></div> : <div className="palette pal-named">
        {COLORED_GROUPS.map(g => (
          <span key={g.id} className="pal-family">
            <Swatch color={chosenGroupColor(g)} label={`Colour of ${g.label}`} title={`${g.label}: click to change`} onChange={c => { const { [g.id]: _, ...rest } = chosen; set(c === ownGroupColor(g) ? rest : { ...rest, [g.id]: c }); }} />
            {g.label}
          </span>
        ))}
        <button className="pal-reset" disabled={!Object.keys(chosen).length} onClick={() => set({})}>Default colours</button>
      </div>}
    </fieldset>
  );
}
