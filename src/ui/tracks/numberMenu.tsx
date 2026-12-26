// A little menu that asks for a number, such as a tempo or how many bars to put in. Enter takes it; Esc or a press outside leaves things as they are.
import { ModuleMenu, type ModMenuItem } from '../moduleMenu';
import { useFieldFocus } from './fieldFocus';

/** The menu. unit: the words after the field; act: what the first entry says; onNumber: takes a number within the limits; step: what the arrows of the field go by, 1 if left out. items, onPick: entries after that. */
export function NumberMenu({ x, y, title, unit, act, value, min, max, step = 1, items = [], onNumber, onPick, onClose }: {
  x: number; y: number; title: string; unit: string; act: string; value: number; min: number; max: number; step?: number;
  items?: ModMenuItem[]; onNumber(n: number): void; onPick?(act: string): void; onClose(): void;
}) {
  const field = useFieldFocus();
  const apply = () => {
    const v = Number(field.current?.value);
    if (field.current?.value && Number.isFinite(v)) onNumber(Math.min(max, Math.max(min, v)));
  };
  return (
    <ModuleMenu x={x} y={y} title={title} onClose={onClose} onPick={a => { if (a === 'number') apply(); else onPick?.(a); }}
      items={[{ act: 'number', label: act, keys: 'Enter' }, ...items]}>
      <label className="tl-numberfield">
        <input ref={field} type="number" min={min} max={max} step={step} defaultValue={value} aria-label={unit[0].toUpperCase() + unit.slice(1)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); apply(); onClose(); } }} />
        {unit}
      </label>
    </ModuleMenu>
  );
}
