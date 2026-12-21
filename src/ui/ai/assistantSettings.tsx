// The Claude assistant part of Settings. Without a key it holds only the field for one, with what a key is for, where to get one and what
// using it means; with a key it shows that one is in use, Forget the key, and the model and effort. See decisions 2, 3 and 8 of docs/ai-plan.md.
import { useState } from 'react';
import { EFFORTS, offeredModels, usableModel } from '../../core/ai/models';
import { Choice } from '../settingRows';
import { setSettings, useSettings } from '../settings';
import { aiKey, useAiKey } from './aiKey';
import { ClearConversation } from './assistantPanel';

/** Where keys are made. */
const CONSOLE_KEYS = 'https://platform.claude.com/settings/keys';

/** The field for the key, shown while there is none. */
function KeyField({ checking, problem }: { checking: boolean; problem?: string }) {
  const [typed, setTyped] = useState('');
  // The typed key leaves the field as soon as it is accepted, so that it is held in one place only
  const use = () => { void aiKey.give(typed).then(ok => { if (ok) setTyped(''); }); };
  return (
    <form className="ai-key" onSubmit={e => { e.preventDefault(); use(); }}>
      <p className="empty">
        Give an API key to let Claude help you use the app, and change songs and instruments when you ask. Make a key in
        the <a href={CONSOLE_KEYS} target="_blank" rel="noopener noreferrer">Claude Console</a>. Its use is billed to your Claude account, and
        what you ask, with your song and instruments, is sent to Anthropic. The key is kept only until this tab is closed or reloaded, and is
        never saved.
      </p>
      <span className="ai-key-row">
        <input type="password" value={typed} onChange={e => setTyped(e.target.value)} placeholder="sk-ant-…" aria-label="Claude API key"
          autoComplete="off" spellCheck={false} disabled={checking} />
        <button type="submit" disabled={checking || !typed.trim()}>{checking ? 'Checking…' : 'Use this key'}</button>
      </span>
      {problem && <p className="ai-key-problem" role="alert">{problem}</p>}
    </form>
  );
}

/** The section in Settings. */
export function AssistantSettings() {
  const state = useAiKey(), s = useSettings();
  if (state.status !== 'ready') {
    return (
      <fieldset className="set-row">
        <legend>Claude assistant</legend>
        <KeyField checking={state.status === 'checking'} problem={state.status === 'none' ? state.problem : undefined} />
      </fieldset>
    );
  }
  const offered = offeredModels(state.models), model = usableModel(s.aiModel, offered), effort = EFFORTS.find(e => e.id === s.aiEffort)!;
  return (
    <>
      <fieldset className="set-row">
        <legend>Claude assistant</legend>
        <p className="ai-key-row">
          <span className="empty">A key is in use until this tab is closed or reloaded.</span>
          <button onClick={() => aiKey.forget()}>Forget the key</button>
        </p>
      </fieldset>
      <Choice label="Claude model" value={model.id} options={offered.map(m => ({ id: m.id, label: m.name }))} onChange={v => setSettings({ aiModel: v })}
        help={`${model.about} Costs $${model.input} per million tokens read and $${model.output} per million written.`} />
      <Choice label="Claude's effort" value={effort.id} options={EFFORTS.map(e => ({ id: e.id, label: e.label }))} onChange={v => setSettings({ aiEffort: v })}
        help={`How long Claude thinks before it answers. ${effort.about}`} />
      <fieldset className="set-row">
        <legend>Conversation</legend>
        <p className="ai-key-row">
          <span className="empty">Kept in this browser until you clear it, so you can go on after a reload. Open the assistant with the Claude button in the toolbar, or Ctrl+I.</span>
          <ClearConversation />
        </p>
      </fieldset>
    </>
  );
}
