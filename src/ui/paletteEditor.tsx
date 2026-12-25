// The palette editors in Settings: the colours that new cables, and new tracks, take in turn, and those of the sections of a song, each one changeable with
// the browser's colour picker, plus adding, removing, taking those of the theme and going back to the default colours.
import { cableColorName, MAX_PALETTE, MIN_PALETTE, newPaletteColor } from '../core/cableOps';
import { CABLE_COLORS, SECTION_COLORS } from '../core/cableColors';
import { SECTION_NAMES } from '../core/sections';
import { setSettings, useSettings } from './settings';
import { useTheme } from './themes';

/** The colours of new cables. */
export const CablePaletteEditor = () => (
  <PaletteEditor title="Cable colours" noun="Cable" palette={useSettings().cablePalette} set={p => setSettings({ cablePalette: p })} ofTheme={useTheme().palettes.cables}
    help="The colours new cables take in turn, and that a click on a cable steps through. Click a colour to change it. Cables already in the rack keep their colours." />
);

/** The colours of new tracks. */
export const TrackPaletteEditor = () => (
  <PaletteEditor title="Track colours" noun="Track" palette={useSettings().trackPalette} set={p => setSettings({ trackPalette: p })} ofTheme={useTheme().palettes.cables}
    help="The colours new tracks take in turn, and that the menu of a track (⋯) offers. Click a colour to change it. Tracks already in the song keep their colours." />
);

/** The colours of the sections of a song. */
export const SectionPaletteEditor = () => (
  <PaletteEditor title="Section colours" noun="Section" palette={useSettings().sectionPalette} set={p => setSettings({ sectionPalette: p })} ofTheme={useTheme().palettes.sections} defaults={SECTION_COLORS}
    help={`The colours the parts of a song take by their names: ${SECTION_NAMES.join(', ')}, in this order, and any of them for other names. The menu of a section offers them too. Click a colour to change it, and the sections that take it change along; those you gave a colour keep it.`} />
);

/** Whether two palettes are the same. */
const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((c, i) => c === b[i]);

/** A palette as a row of colour swatches, each a colour picker with a remove button. noun: what the colours are for; defaults: the colours it starts with; ofTheme: those the theme in use
    suggests, offered where they are others. */
function PaletteEditor({ title, noun, help, palette, set, ofTheme, defaults = CABLE_COLORS }: { title: string; noun: string; help: string; palette: readonly string[]; set(p: string[]): void; ofTheme: readonly string[]; defaults?: readonly string[] }) {
  return (
    <fieldset className="set-row">
      <legend>{title}</legend>
      <p className="empty">{help}</p>
      <div className="palette">
        {palette.map((c, i) => (
          <span key={i} className="pal-item">
            <label className="pal-swatch" style={{ background: c }} title={`${cableColorName(c)}: click to change`}>
              <input type="color" value={c} aria-label={`${noun} colour ${i + 1}, ${cableColorName(c)}`}
                onChange={e => {
                  const v = e.target.value.toLowerCase();
                  // A colour already in the palette would come up twice as often, and clicking a cable stop there: keep each colour once
                  if (palette.some((x, j) => j !== i && x === v)) return;
                  set(palette.map((x, j) => (j === i ? v : x)));
                }} />
            </label>
            <button className="pal-del" disabled={palette.length <= MIN_PALETTE} aria-label={`Remove ${cableColorName(c)}`}
              title={palette.length <= MIN_PALETTE ? `A palette needs at least ${MIN_PALETTE} colours` : 'Remove this colour'}
              onClick={() => set(palette.filter((_, j) => j !== i))}>×</button>
          </span>
        ))}
        <button className="pal-add" disabled={palette.length >= MAX_PALETTE} onClick={() => set([...palette, newPaletteColor(palette, defaults)])}
          title={palette.length >= MAX_PALETTE ? `At most ${MAX_PALETTE} colours` : 'Add a colour'}>+ Add</button>
        {!same(ofTheme, defaults) && <button className="pal-reset" disabled={same(palette, ofTheme)} onClick={() => set([...ofTheme])}
          title="Take the colours that suit the theme in use, in place of these">Colours of the theme</button>}
        <button className="pal-reset" disabled={same(palette, defaults)} onClick={() => set([...defaults])}>Default colours</button>
      </div>
    </fieldset>
  );
}
