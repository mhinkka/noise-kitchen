// The Claude assistant part of Settings. Without a key it holds only the field for one, with what a key is for, where to get one and what
// using it means (KeyPolicy: at the user's own risk, and how the key is handled); with a key it shows that one is in use, Forget the key,
// the same policy folded, and the model and effort. See decisions 2, 3 and 8 of docs/ai-plan.md.
import { useState } from 'react';
import { EFFORTS, offeredModels, usableModel } from '../../core/ai/models';
import { Choice } from '../settingRows';
import { setSettings, useSettings } from '../settings';
import { aiKey, useAiKey } from './aiKey';
import { ClearConversation } from './assistantPanel';

/** Where keys are made. */
const CONSOLE_KEYS = 'https://platform.claude.com/settings/keys';

/**
 * What giving a key means: at the user's own risk, and how the app handles the key. Shown above the field, and while a key is in use. Say
 * here only what the code does (aiKey.ts, claudeClient.ts, decision 48).
 */
function KeyPolicy() {
  return (
    <div className="ai-policy" role="note">
      <b>You enter your API key at your own risk.</b>
      <p>
        Noise Kitchen is offered as it is, without any warranty. You are responsible for your key and for what its use costs, including what
        the assistant does with it while you ask, and the assistant may make mistakes. Anything running in this browser tab, such as a browser
        extension, could read the key while it is in use. Use a key made only for this, with a spending limit set in the Claude Console, and
        delete it there when you no longer need it.
      </p>
      <p>How the app handles your key:</p>
      <ul>
        <li>It is held only in this tab’s memory, and forgotten when you press <i>Forget the key</i>, reload the page, or close the tab.</li>
        <li>It is never written anywhere: not in the browser’s storage or cookies, nor in songs, files, share links or the conversation kept.</li>
        <li>It is sent from your browser straight to Anthropic’s API, and to nowhere else: the page’s security policy lets it connect to no other site. Noise Kitchen has no server of its own.</li>
        <li>Only what you ask, with what the assistant reads of your song, instruments and the app, is sent with it.</li>
      </ul>
    </div>
  );
}

/** The field for the key, shown while there is none. */
function KeyField({ checking, problem }: { checking: boolean; problem?: string }) {
  const [typed, setTyped] = useState('');
  // The typed key leaves the field as soon as it is accepted, so that it is held in one place only
  const use = () => { void aiKey.give(typed).then(ok => { if (ok) setTyped(''); }); };
  return (
    <form className="ai-key" onSubmit={e => { e.preventDefault(); use(); }}>
      <p className="empty">
        Give a Claude API key to let the assistant help you use the app, and change songs and instruments when you ask. Make a key in
        the <a href={CONSOLE_KEYS} target="_blank" rel="noopener noreferrer">Claude Console</a>. Its use is billed to your Claude account.
      </p>
      <KeyPolicy />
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
        <legend>Assistant</legend>
        <KeyField checking={state.status === 'checking'} problem={state.status === 'none' ? state.problem : undefined} />
      </fieldset>
    );
  }
  const offered = offeredModels(state.models), model = usableModel(s.aiModel, offered), effort = EFFORTS.find(e => e.id === s.aiEffort)!;
  return (
    <>
      <fieldset className="set-row">
        <legend>Assistant</legend>
        <p className="ai-key-row">
          <span className="empty">A key is in use until this tab is closed or reloaded.</span>
          <button onClick={() => aiKey.forget()}>Forget the key</button>
        </p>
        <details className="ai-policy-fold">
          <summary>Your key: at your own risk, and how it is handled</summary>
          <KeyPolicy />
        </details>
      </fieldset>
      <Choice label="Model" value={model.id} options={offered.map(m => ({ id: m.id, label: m.name }))} onChange={v => setSettings({ aiModel: v })}
        help={`${model.about} Costs $${model.input} per million tokens read and $${model.output} per million written.`} />
      <Choice label="Effort" value={effort.id} options={EFFORTS.map(e => ({ id: e.id, label: e.label }))} onChange={v => setSettings({ aiEffort: v })}
        help={`How long the assistant thinks before it answers. ${effort.about}`} />
      <fieldset className="set-row">
        <legend>Conversation</legend>
        <p className="ai-key-row">
          <span className="empty">Kept in this browser until you clear it, so you can go on after a reload. Open the assistant with the Assistant button in the toolbar, or Ctrl+I.</span>
          <ClearConversation />
        </p>
      </fieldset>
    </>
  );
}
