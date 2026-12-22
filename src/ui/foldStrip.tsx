// What folds a panel at the side of a view away: the narrow strip that stands in its place, and the button in its header. Shared by the
// palettes at the left (palette.tsx) and the assistant at the right (ai/assistantDock.tsx).

/** The side of the view a panel is at: it folds towards that side. */
export type PanelSide = 'left' | 'right';

/** The strip in place of a folded panel, with its name written upwards. tip: what the panel is for; busy: something goes on in it. */
export function FoldStrip({ label, title, tip, side = 'left', busy = false, onOpen }: {
  label: string; title: string; tip: string; side?: PanelSide; busy?: boolean; onOpen(): void;
}) {
  return (
    <button className={'pal-strip' + (side === 'right' ? ' right' : '') + (busy ? ' busy' : '')} aria-expanded={false} onClick={onOpen}
      data-tip={`${tip} Click to open.`} data-tip-title={title}>
      <span>{label}</span>
    </button>
  );
}

/** The button that folds an open panel away. keys: its shortcut, if any. */
export function FoldButton({ title, side = 'left', keys, onFold }: { title: string; side?: PanelSide; keys?: string; onFold(): void }) {
  return (
    <button className="pal-fold" aria-expanded aria-label={`Fold away ${title}`} title={`Fold this panel away${keys ? ` (${keys})` : ''}`} onClick={onFold}>
      {side === 'left' ? '◂' : '▸'}
    </button>
  );
}
