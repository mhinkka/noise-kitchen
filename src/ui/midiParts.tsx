// What the dialogs that open and save MIDI files share: the list of parts, each with a tick, what it is and what plays it,
// and the remarks under it.

/** A part in the list. about: a few words under its name; mark: a sign before its choice; locked: why it cannot be ticked. */
export interface MidiRow { key: string; name: string; about: string; on: boolean; mark?: string; locked?: string; choice: React.ReactNode }

/** noun: what the rows are, "part" or "track". onTick ticks a row, or all that can be. */
export function MidiPartList({ noun, rows, onTick }: { noun: string; rows: readonly MidiRow[]; onTick(on: boolean, row?: number): void }) {
  const free = rows.filter(r => !r.locked), all = free.length > 0 && free.every(r => r.on), none = !free.some(r => r.on);
  return (
    <>
      <label className="midi-all"><input type="checkbox" checked={all} disabled={!free.length} ref={el => { if (el) el.indeterminate = !all && !none; }}
        onChange={() => onTick(!all)} />{rows.length === 1 ? `1 ${noun}` : `All ${rows.length} ${noun}s`}</label>
      <ul className="midi-parts">
        {rows.map((r, i) => (
          <li key={r.key} className={r.on ? undefined : 'out'}>
            <label data-tip={r.locked}><input type="checkbox" checked={r.on} disabled={!!r.locked} onChange={e => onTick(e.target.checked, i)} />
              <span className="midi-part"><b>{r.name}</b><small>{r.about}</small></span></label>
            <span className="midi-near" aria-hidden="true">{r.mark}</span>
            {r.choice}
          </li>
        ))}
      </ul>
    </>
  );
}

/** What to know before going on, if anything. */
export function MidiRemarks({ remarks }: { remarks: readonly string[] }) {
  return remarks.length > 0 && <div className="note bad midi-remarks"><b>Good to know</b><ul>{remarks.map(r => <li key={r}>{r}</li>)}</ul></div>;
}
