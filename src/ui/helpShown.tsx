// The help window, while it is open: the guide of a view, or the documentation of a module.
import { isKnownType } from '../modules';
import { ModuleHelp } from './help';
import { useOpenHelp } from './openHelp';
import { useGuideKey, ViewGuideWindow } from './viewHelp';

/** Draws what is open, and listens for the ? key. */
export function HelpShown() {
  const open = useOpenHelp();
  useGuideKey();
  if (!open) return null;
  if (open.view) return <ViewGuideWindow of={open} id={open.view} />;
  return isKnownType(open.module) ? <ModuleHelp of={open} type={open.module} /> : null;
}
