// A list to choose one of a few named things from, with its label beside it: the lyrics of a song that has several, or a visualizer.
/** The list. none: what choosing nothing is called, where one may (at and onChange have −1 for it); tip: what it is for. */
export function NamedChoice({ label, names, at, none, tip, onChange }: { label: string; names: readonly string[]; at: number; none?: string; tip?: string; onChange(at: number): void }) {
  return (
    <label className="nchoice" title={tip}>{label}
      <select value={at} onChange={e => onChange(+e.target.value)}>
        {none && <option value={-1}>{none}</option>}
        {names.map((n, i) => <option key={n} value={i}>{n}</option>)}
      </select>
    </label>
  );
}
