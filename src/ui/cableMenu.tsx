// The cable menu: opened by right-clicking a cable, or holding a finger on it. It picks the cable's
// colour from a row of swatches, steps to the next colour, or removes the cable. With a mouse, a click
// on a cable also steps its colour (see Cables in App.tsx).
import { cableColorName, nextCableColor } from '../core/cableOps';
import type { Cable } from '../core/types';
import { ModuleMenu } from './moduleMenu';
import { useSettings } from './settings';

/** The menu for `cable` at screen point (x, y), titled with what it connects. */
export function CableMenu({ x, y, cable, title, onColor, onRemove, onClose }: {
  x: number; y: number; cable: Cable; title: string;
  onColor(color: string): void; onRemove(): void; onClose(): void;
}) {
  const palette = useSettings().cablePalette;
  return (
    <ModuleMenu x={x} y={y} title={title} color={cable.color} onClose={onClose}
      items={[
        { act: 'next', label: 'Next colour', keys: 'Click' },
        { act: 'remove', label: 'Remove cable', keys: 'Double-click', sep: true },
      ]}
      onPick={act => (act === 'next' ? onColor(nextCableColor(cable.color, palette)) : onRemove())}>
      <div className="swatches" role="group" aria-label="Cable colour">
        {palette.map(c => (
          <button key={c} className={'swatch' + (c === cable.color ? ' cur' : '')} style={{ background: c }}
            aria-label={cableColorName(c)} aria-pressed={c === cable.color} title={cableColorName(c)}
            onClick={() => { onClose(); onColor(c); }} />
        ))}
      </div>
    </ModuleMenu>
  );
}
