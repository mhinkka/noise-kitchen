// A row of colours to choose from, in the menus of cables, tracks and sections.
import { cableColorName } from '../core/cableOps';

/** The colours of a palette as round buttons. label: what they colour; current: the colour it has now. */
export function Swatches({ label, palette, current, onPick }: { label: string; palette: readonly string[]; current: string; onPick(color: string): void }) {
  return (
    <div className="swatches" role="group" aria-label={label}>
      {palette.map(c => (
        <button key={c} className={'swatch' + (c === current ? ' cur' : '')} style={{ background: c }} aria-label={cableColorName(c)} aria-pressed={c === current} title={cableColorName(c)}
          onClick={() => onPick(c)} />
      ))}
    </div>
  );
}
