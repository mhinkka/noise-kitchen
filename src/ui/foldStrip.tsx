// What folds a panel at the side of a view away: the narrow strip that stands in its place, and the button in its header. Shared by the
// palettes at the left (palette.tsx) and the assistant at the right (ai/assistantDock.tsx); the button also closes the editors at the bottom
// (passage/closeEditor.tsx).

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

/** The triangle on the button, which points to where the panel goes. */
const POINTS: Record<PanelSide | 'down', string> = { left: '◂', right: '▸', down: '▾' };

/** The button that folds an open panel away. keys: its shortcut, if any; label, tip: what it is called and tells, where that is not folding. */
export function FoldButton({ title, side = 'left', keys, label, tip, onFold }: { title: string; side?: PanelSide | 'down'; keys?: string; label?: string; tip?: string; onFold(): void }) {
  return (
    <button className="pal-fold" aria-expanded aria-label={label ?? `Fold away ${title}`} title={`${tip ?? 'Fold this panel away'}${keys ? ` (${keys})` : ''}`} onClick={onFold}>
      {POINTS[side]}
    </button>
  );
}
