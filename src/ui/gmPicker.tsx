// Choosing a General MIDI program: the list of them, and the MIDI program field of Instrument properties, which says which one
// an instrument stands for.
import { GM_DRUMS, GM_FAMILIES, gmNumber, type GmProgram } from '../core/generalMidi';

/** Every program as options of a select, by family, and the drums. gmOf reads the value back. */
export const GmOptions = () => (
  <>
    {GM_FAMILIES.map((f, i) => (
      <optgroup key={f.name} label={f.name}>
        {f.programs.map((name, j) => { const n = gmNumber(i, j); return <option key={n} value={n}>{n} · {name}</option>; })}
      </optgroup>
    ))}
    <optgroup label="Drums"><option value="drums">{GM_DRUMS}</option></optgroup>
  </>
);

/** The program that an option of GmOptions stands for. */
export const gmOf = (value: string): GmProgram => (value === 'drums' ? value : +value);

/** value: the program chosen, if any; onChange: set it, or null for none. disabled: for a built-in instrument. */
export function GmPicker({ id, value, disabled, onChange }: {
  id: string; value: GmProgram | undefined; disabled?: boolean; onChange(gm: GmProgram | null): void;
}) {
  return (
    <div className="catpick">
      <div className="catrow">
        <select id={id} value={value ?? ''} disabled={disabled}
          onChange={e => onChange(e.target.value ? gmOf(e.target.value) : null)}>
          <option value="">None</option>
          <GmOptions />
        </select>
      </div>
    </div>
  );
}
