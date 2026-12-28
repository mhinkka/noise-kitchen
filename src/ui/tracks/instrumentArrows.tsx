// The two arrows beside an instrument's name, which give its track the previous or the next instrument of the same kind.

/** The arrows. category: of the instrument the track has; without one there is nothing to go through. */
export function InstrumentArrows({ name, category, onStep }: { name: string; category?: string; onStep(by: 1 | -1): void }) {
  const arrow = (by: 1 | -1) => {
    const which = by < 0 ? 'Previous' : 'Next';
    return (
      // A press does not take the focus, so that Space still plays the song
      <button className="inst-step" disabled={!category} aria-label={`${which} instrument for ${name}`} onMouseDown={e => e.preventDefault()} onClick={() => onStep(by)}
        title={category ? `${which} instrument in ${category} (key ${by < 0 ? ',' : '.'}, or with Shift the ${by < 0 ? 'previous' : 'next'} category). The song can go on playing while you compare. Undo brings back the one you had.` : 'This instrument has no category. Choose one in Instrument properties, to go through others like it.'}>
        {by < 0 ? '‹' : '›'}
      </button>
    );
  };
  return <span className="inst-steps" role="group" aria-label={`Try other instruments for ${name}`}>{arrow(-1)}{arrow(1)}</span>;
}
