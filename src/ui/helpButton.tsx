// The round ? that opens the documentation of a module: on its panel, and beside its name in Module properties.
import type { ModuleSpec } from '../core/types';

/** The button. of: what the module is; onPointerDown: what a press does before it is a click, as on a panel, where it must not drag. */
export const HelpButton = ({ of: { def, doc }, onOpen, onPointerDown }: { of: Pick<ModuleSpec, 'def' | 'doc'>; onOpen(): void; onPointerDown?(e: React.PointerEvent): void }) => (
  <button type="button" className="help-btn" aria-label={`${def.name} documentation`} data-tip={doc.about} data-tip-title={`${def.name} · click for the full guide`}
    onPointerDown={onPointerDown} onClick={onOpen}>?</button>
);
