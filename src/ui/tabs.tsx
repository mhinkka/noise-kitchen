// A row of tabs for a dialog: one panel shows at a time. Follows the WAI-ARIA tabs pattern: the
// arrow keys, Home and End move between tabs, and only the chosen tab is in the Tab order. In a dialog, choosing a tab keeps
// the dialog's top where it was: only its size changes.
import { useLayoutEffect, useRef } from 'react';
import { pinDialogTop } from './dialogDrag';

/** One tab: its id and its label. */
export interface TabDef<T extends string> { id: T; label: string }

/**
 * The tab row. idBase names the tabs and their panel, for screen readers (see tabPanelProps).
 * className adds a class to the row, for a different look, such as a small switch beside a field.
 */
export function Tabs<T extends string>({ tabs, value, onChange, idBase, label, className }: {
  tabs: readonly TabDef<T>[]; value: T; onChange(id: T): void; idBase: string; label: string; className?: string;
}) {
  const row = useRef<HTMLDivElement>(null);
  // The dialog and its top before a tab was chosen, put back once the new panel is laid out, before it is painted
  const kept = useRef<{ dialog: HTMLElement; top: number } | null>(null);
  useLayoutEffect(() => {
    const k = kept.current;
    kept.current = null;
    if (k) pinDialogTop(k.dialog, k.top);
  }, [value]);
  const choose = (id: T) => {
    if (id === value) return;
    const dialog = row.current?.closest<HTMLElement>('[role=dialog]');
    if (dialog) kept.current = { dialog, top: dialog.getBoundingClientRect().top };
    onChange(id);
  };
  const go = (i: number) => {
    const t = tabs[(i + tabs.length) % tabs.length];
    choose(t.id);
    row.current?.querySelector<HTMLButtonElement>(`#${idBase}-tab-${t.id}`)?.focus();
  };
  return (
    <div className={'tabs' + (className ? ' ' + className : '')} role="tablist" aria-label={label} ref={row} onKeyDown={e => {
      const i = tabs.findIndex(t => t.id === value);
      const to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
      if (to !== null) { e.preventDefault(); go(to); }
    }}>
      {tabs.map(t => (
        <button key={t.id} id={`${idBase}-tab-${t.id}`} role="tab" type="button" aria-selected={t.id === value}
          aria-controls={`${idBase}-panel`} tabIndex={t.id === value ? 0 : -1} className={t.id === value ? 'on' : undefined}
          onClick={() => choose(t.id)}>{t.label}</button>
      ))}
    </div>
  );
}

/** The attributes for the panel under a Tabs row, showing tab `value`. */
export const tabPanelProps = (idBase: string, value: string) =>
  ({ id: `${idBase}-panel`, role: 'tabpanel', 'aria-labelledby': `${idBase}-tab-${value}` });
