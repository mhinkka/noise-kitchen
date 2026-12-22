// Chooses one of the twelve notes, as the root of a key or a chord.
const NOTES = Array.from({ length: 12 }, (_, i) => i);

/** The field. value: the note chosen, 0 for C to 11, or undefined for none; name: what each is called; none: what choosing no note is called, where that can be done. */
export function NoteSelect({ label, value, name, none, onChange }: { label: string; value?: number; name(note: number): string; none?: string; onChange(note?: number): void }) {
  return (
    <select aria-label={label} value={value ?? ''} onChange={e => onChange(e.target.value === '' ? undefined : Number(e.target.value))}>
      {none !== undefined ? <option value="">{none}</option> : value === undefined && <option value="" disabled>Note</option>}
      {NOTES.map(n => <option key={n} value={n}>{name(n)}</option>)}
    </select>
  );
}
