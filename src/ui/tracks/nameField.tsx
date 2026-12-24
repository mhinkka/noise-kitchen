// The field that a track or a scene is renamed in, in the place of its name.
import { useRef } from 'react';

/** The field. onDone gets the new name on Enter or on leaving the field, or null on Esc or for no change. */
export function NameField({ name, placeholder, label, title, max, className = 'trk-rename', onDone }: {
  name: string; placeholder: string; label: string; title: string; max: number; className?: string; onDone(name: string | null): void;
}) {
  const done = useRef(false);
  const end = (value: string | null) => {
    if (done.current) return; // removing the field also makes it lose the focus
    done.current = true;
    onDone(value === name ? null : value);
  };
  return (
    <input className={className} autoFocus defaultValue={name} placeholder={placeholder} maxLength={max} aria-label={label}
      title={title} onFocus={e => e.target.select()} onBlur={e => end(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter') end(e.currentTarget.value); else if (e.key === 'Escape') end(null); }} />
  );
}
