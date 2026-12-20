// The MIDI program field of Instrument properties: which General MIDI instrument this one stands for.
import { GM_DRUMS, GM_FAMILIES, gmNumber, type GmProgram } from '../core/generalMidi';

/** value: the program chosen, if any; onChange: set it, or null for none. disabled: for a built-in instrument. */
export function GmPicker({ id, value, disabled, onChange }: {
  id: string; value: GmProgram | undefined; disabled?: boolean; onChange(gm: GmProgram | null): void;
}) {
  return (
    <div className="catpick">
      <div className="catrow">
        <select id={id} value={value ?? ''} disabled={disabled}
          onChange={e => { const v = e.target.value; onChange(v === '' ? null : v === 'drums' ? v : +v); }}>
          <option value="">None</option>
          {GM_FAMILIES.map((f, i) => (
            <optgroup key={f.name} label={f.name}>
              {f.programs.map((name, j) => { const n = gmNumber(i, j); return <option key={n} value={n}>{n} · {name}</option>; })}
            </optgroup>
          ))}
          <optgroup label="Drums"><option value="drums">{GM_DRUMS}</option></optgroup>
        </select>
      </div>
    </div>
  );
}
