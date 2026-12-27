// Choosing between the lyrics of a song that has several, in the lyrics view and where they go into a file.
/** The list. names: of all lyrics; none: what choosing no lyrics is called, where one may (onChange gets −1). */
export function LyricChoice({ label, names, at, none, onChange }: { label: string; names: readonly string[]; at: number; none?: string; onChange(at: number): void }) {
  return (
    <label className="ly-choice">{label}
      <select value={at} onChange={e => onChange(+e.target.value)}>
        {none && <option value={-1}>{none}</option>}
        {names.map((n, i) => <option key={n} value={i}>{n}</option>)}
      </select>
    </label>
  );
}
