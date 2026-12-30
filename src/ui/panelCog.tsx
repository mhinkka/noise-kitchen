// The small cog on a module's panel that opens a window with more settings than the panel has room for.

/** The button. label: its name; tip: what the window is for. */
export function PanelCog({ label, tip, onClick }: { label: string; tip?: string; onClick(): void }) {
  return (
    <button className="recgear" aria-label={label} aria-haspopup="dialog" data-tip-title={label} data-tip={tip} onClick={onClick}>
      <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M6.6 1h2.8l.4 2 1.3.7 1.9-.8 1.4 2.4-1.5 1.4v1.5l1.5 1.4-1.4 2.4-1.9-.8-1.3.7-.4 2H6.6l-.4-2-1.3-.7-1.9.8L1.6 10l1.5-1.4V7.1L1.6 5.7 3 3.3l1.9.8 1.3-.7zM8 5.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8z" /></svg>
    </button>
  );
}
