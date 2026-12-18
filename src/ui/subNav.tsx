// The bar above the rack while it shows the inside of a sub-patch: where you are, the way back out,
// and the sub-patch's Edit dialog.

/**
 * names: the sub-patches gone into, outermost first. onGo(n) goes out to level n (0 is the rack);
 * onEdit opens the Edit dialog of the innermost sub-patch.
 */
export function SubNav({ names, onGo, onEdit }: { names: string[]; onGo(n: number): void; onEdit(): void }) {
  const stop = (e: React.PointerEvent) => e.stopPropagation(); // not a rectangle selection on the rack
  return (
    <nav className="subnav" aria-label="Sub-patch you are in" onPointerDown={stop}>
      <button className="subnav-up" onClick={() => onGo(names.length - 1)} title="Back out one level (Esc)" aria-label="Back out one level">↑</button>
      <ol>
        <li><button onClick={() => onGo(0)} title="Back to the rack">Rack</button></li>
        {names.map((n, i) => (
          <li key={i}>
            {i < names.length - 1
              ? <button onClick={() => onGo(i + 1)} title={`Back to inside ${n}`}>{n}</button>
              : <b aria-current="location">{n}</b>}
          </li>
        ))}
      </ol>
      <span className="subnav-hint">Inside a sub-patch: edit it like the rack. Ringed jacks are its own jacks.</span>
      <button className="subnav-edit" onClick={onEdit} title="Name it, and choose its jacks and the knobs on its panel">Jacks and knobs…</button>
    </nav>
  );
}
