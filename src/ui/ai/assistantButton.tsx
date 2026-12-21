// The toolbar button that opens and closes the assistant's panel, and its shortcut Ctrl+I (⌘I). Both exist only while the assistant can ask
// Claude: with a key, or on the user's Claude plan (assistantAccess.ts).
import { useEffect } from 'react';
import { setSettings, useSettings } from '../settings';
import { useAssistantWay } from './assistantAccess';

/** Opens the panel when closed, and closes it when open. */
const toggle = (open: boolean) => setSettings({ assistantOpen: !open });

/** The button, which also listens for Ctrl+I. Renders nothing while the assistant cannot ask. */
export function AssistantButton() {
  const on = useAssistantWay() !== null, { assistantOpen } = useSettings();
  useEffect(() => {
    if (!on) return;
    // Listens everywhere, the panel's own field included, so that the same keys close it again
    const kd = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'i') { e.preventDefault(); toggle(assistantOpen); }
    };
    addEventListener('keydown', kd);
    return () => removeEventListener('keydown', kd);
  }, [on, assistantOpen]);
  if (!on) return null;
  return (
    <button className={'ai-btn' + (assistantOpen ? ' on' : '')} aria-pressed={assistantOpen} onClick={() => toggle(assistantOpen)}
      data-tip="Ask the assistant how to do something, or what a module does. It sees what you see in the app. (Ctrl+I)" data-tip-title="Assistant">
      Assistant
    </button>
  );
}
