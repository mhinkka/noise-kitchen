// The cable palette editor in Settings: the colours new cables take in turn, each one changeable with
// the browser's colour picker, plus adding, removing and going back to the default colours.
import { cableColorName, MAX_PALETTE, MIN_PALETTE, newPaletteColor } from '../core/cableOps';
import { CABLE_COLORS } from '../core/cableColors';
import { setSettings, useSettings } from './settings';

/** The palette as a row of colour swatches, each a colour picker with a remove button. */
export function CablePaletteEditor() {
  const palette = useSettings().cablePalette;
  const set = (p: string[]) => setSettings({ cablePalette: p });
  const isDefault = palette.length === CABLE_COLORS.length && palette.every((c, i) => c === CABLE_COLORS[i]);
  return (
    <fieldset className="set-row">
      <legend>Cable colours</legend>
      <p className="empty">The colours new cables take in turn, and that a click on a cable steps through. Click a colour to change it. Cables already in the rack keep their colours.</p>
      <div className="palette">
        {palette.map((c, i) => (
          <span key={i} className="pal-item">
            <label className="pal-swatch" style={{ background: c }} title={`${cableColorName(c)}: click to change`}>
              <input type="color" value={c} aria-label={`Cable colour ${i + 1}, ${cableColorName(c)}`}
                onChange={e => {
                  const v = e.target.value.toLowerCase();
                  // A colour already in the palette would make clicking a cable stop there: keep each colour once
                  if (palette.some((x, j) => j !== i && x === v)) return;
                  set(palette.map((x, j) => (j === i ? v : x)));
                }} />
            </label>
            <button className="pal-del" disabled={palette.length <= MIN_PALETTE} aria-label={`Remove ${cableColorName(c)}`}
              title={palette.length <= MIN_PALETTE ? `A palette needs at least ${MIN_PALETTE} colours` : 'Remove this colour'}
              onClick={() => set(palette.filter((_, j) => j !== i))}>×</button>
          </span>
        ))}
        <button className="pal-add" disabled={palette.length >= MAX_PALETTE} onClick={() => set([...palette, newPaletteColor(palette)])}
          title={palette.length >= MAX_PALETTE ? `At most ${MAX_PALETTE} colours` : 'Add a colour'}>+ Add</button>
        <button className="pal-reset" disabled={isDefault} onClick={() => set([...CABLE_COLORS])}>Default colours</button>
      </div>
    </fieldset>
  );
}
