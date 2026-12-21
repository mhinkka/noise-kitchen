// The rows of the Settings dialog: a choice among a few, and a setting that is on or off.

/** One choice among a few, as a row of options. */
export function Choice<T extends string | number>({ label, help, value, options, onChange }: {
  label: string; help: string; value: T; options: { id: T; label: string }[]; onChange(v: T): void;
}) {
  return (
    <fieldset className="set-row">
      <legend>{label}</legend>
      <p className="empty">{help}</p>
      <div className="set-opts">
        {options.map(o => (
          <label key={String(o.id)} className={o.id === value ? 'on' : undefined}>
            <input type="radio" name={label} checked={o.id === value} onChange={() => onChange(o.id)} />{o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** A setting that is on or off. */
export function Toggle({ label, help, value, onChange }: { label: string; help: string; value: boolean; onChange(v: boolean): void }) {
  return (
    <label className="set-row set-check">
      <input type="checkbox" checked={value} onChange={e => onChange(e.target.checked)} />
      <span><b>{label}</b><span className="empty">{help}</span></span>
    </label>
  );
}
