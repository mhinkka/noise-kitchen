// The assistant's place at the right edge of the app: its panel, or the strip it folds into, as the palettes at the left have, and the
// shortcut Ctrl+I (⌘I) that opens and folds it. Nothing of it exists until the assistant is enabled, with a key or on the user's Claude
// plan (assistantAccess.ts).
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { FoldStrip } from '../foldStrip';
import { setSettings, useSettings } from '../settings';
import { useAssistantWay } from './assistantAccess';
import { AssistantPanel } from './assistantPanel';
import type { Assistant } from './useAssistant';

/** The panel or its strip. Renders nothing, and listens for no key, while the assistant is not enabled. */
export function AssistantDock({ assistant }: { assistant: Assistant }) {
  const on = useAssistantWay() !== null, { assistantOpen: open } = useSettings();
  const running = useSyncExternalStore(assistant.loop.subscribe, () => assistant.loop.running);
  /** What is typed and not sent, kept while the panel is folded. */
  const [draft, setDraft] = useState('');
  /** Whether it was opened by hand, rather than with the page: then typing goes to its field. */
  const [byHand, setByHand] = useState(false);
  const show = useCallback((o: boolean) => { setByHand(o); setSettings({ assistantOpen: o }); }, []);
  useEffect(() => {
    if (!on) return;
    // Listens everywhere, the panel's own field included, so that the same keys fold it again
    const kd = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'i') { e.preventDefault(); show(!open); }
    };
    addEventListener('keydown', kd);
    return () => removeEventListener('keydown', kd);
  }, [on, open, show]);
  if (!on) return null;
  if (!open) {
    return <FoldStrip side="right" label="Assistant" title="Assistant" busy={running} onOpen={() => show(true)}
      tip="Ask how to do something, what a module does, or for a change to your song. The assistant sees what you see in the app. (Ctrl+I)" />;
  }
  return <AssistantPanel loop={assistant.loop} onShow={assistant.show} suggest={assistant.suggest} text={draft} setText={setDraft} focus={byHand} onFold={() => show(false)} />;
}
