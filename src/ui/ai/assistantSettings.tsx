// The Claude assistant part of Settings. Without a key it holds only the field for one, with what a key is for, where to get one and what
// using it means (KeyPolicy: at the user's own risk, and how the key is handled); with a key it shows that one is in use, Forget the key,
// the same policy folded, and the model and effort. On claude.ai, where the assistant may use the user's Claude plan instead, it says so,
// and that a key works only on GitHub Pages, as claude.ai lets the page reach no other site (decision 55). See decisions 2, 3 and 8 of docs/ai-plan.md.
import { useRef } from 'react';
import { offeredModels, usableModel } from '../../core/ai/models';
import { WEB_SEARCH_PRICE } from '../../core/ai/cost';
import { Toggle } from '../settingRows';
import { setSettings, useSettings } from '../settings';
import { aiKey, useAiKey } from './aiKey';
import { useWebSearchRefused } from './webSearchAccess';
import { useAssistantWay } from './assistantAccess';
import { ModelChoice } from './modelChoice';
import { ClearConversation } from './assistantPanel';

/** What the tooltip of Web search says of organizations. */
const WEB_SEARCH_TIP = 'The searches are made by Anthropic’s servers, not by this page, and billed to your Claude account. Web search must be allowed for your organization: an admin turns it on in the Claude Console, under Settings → Capabilities. If it is not allowed, the assistant finds out at your next question, answers without it, and this switch is turned off until you give a key again.';

/** The tooltip once the API has refused web search for the key. */
const WEB_SEARCH_REFUSED = 'Your organization does not allow web search with this key: the API refused a question with it, and answered without it. An admin can turn web search on in the Claude Console, under Settings → Capabilities. Then forget the key and give it again here to try once more.';

/** The app on GitHub Pages, where an API key can be used. */
const PAGES = 'https://mhinkka.github.io/noise-kitchen/';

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
        <li>The app never writes it anywhere: not in the browser’s storage or cookies, nor in songs, files, share links or the conversation kept.</li>
        <li>Your browser or password manager may offer to save it and fill it in next time. That is between you and it: the app neither sees nor asks for what is saved there.</li>
        <li>It is sent from your browser straight to Anthropic’s API, and to nowhere else: the page’s security policy lets it connect to no other site. Noise Kitchen has no server of its own.</li>
        <li>Only what you ask, with what the assistant reads of your song, instruments and the app, is sent with it.</li>
      </ul>
    </div>
  );
}

/** The name a password manager keeps the key under, as the site may have other passwords. */
const KEY_NAME = 'Noise Kitchen: Claude API key';

/**
 * The field for the key, shown while there is none. To the browser it is a sign-in form with its name filled in, so that a password manager
 * offers to fill in the key and to save it. What the field holds is read only as it is used: a manager may fill it without telling React. The label, the ids and the
 * method are what 1Password's guide for websites asks for.
 */
function KeyField({ checking, problem }: { checking: boolean; problem?: string }) {
  const field = useRef<HTMLInputElement>(null);
  // The typed key leaves the field as soon as it is accepted, so that it is held in one place only
  const use = () => { const input = field.current!; void aiKey.give(input.value).then(ok => { if (ok) input.value = ''; }); };
  return (
    <form id="claude-key" className="ai-key" method="post" onSubmit={e => { e.preventDefault(); use(); }}>
      <p className="empty">
        Give a Claude API key to let the assistant help you use the app, and change songs and instruments when you ask. Make a key in
        the <a href={CONSOLE_KEYS} target="_blank" rel="noopener noreferrer">Claude Console</a>. Its use is billed to your Claude account.
      </p>
      <KeyPolicy />
      <label className="ai-key-label" htmlFor="claude-key-password">Claude API key</label>
      <span className="ai-key-row">
        <input id="claude-key-username" className="ai-key-name" type="text" name="username" autoComplete="username" value={KEY_NAME} readOnly tabIndex={-1} aria-hidden="true" />
        <input ref={field} id="claude-key-password" type="password" name="password" required placeholder="sk-ant-…"
          autoComplete="current-password" spellCheck={false} readOnly={checking} />
        <button type="submit" disabled={checking}>{checking ? 'Checking…' : 'Use this key'}</button>
      </span>
      {problem && <p className="ai-key-problem" role="alert">{problem}</p>}
    </form>
  );
}

/** What using the plan means, where the assistant uses it. */
const PLAN_NOTE = 'Here on claude.ai the assistant uses your own Claude plan, with no API key: what it does counts toward your plan’s usage limits, as a chat with Claude does, and costs nothing more. claude.ai asks you once to allow it, at your first question.';

/** The tooltip of Web search on the plan, where it cannot be used. */
const WEB_SEARCH_PLAN = 'On your Claude plan, the assistant cannot search the web while it uses the app’s tools, which it needs for every question. With an API key, on GitHub Pages, it can.';

/** The section in Settings. */
export function AssistantSettings() {
  const state = useAiKey(), way = useAssistantWay(), s = useSettings(), refused = useWebSearchRefused();
  const field = <KeyField checking={state.status === 'checking'} problem={state.status === 'none' ? state.problem : undefined} />;
  if (!way) return <fieldset className="set-row"><legend>Assistant</legend>{field}</fieldset>;
  const onPlan = way === 'plan', searchRefused = onPlan || refused;
  const offered = offeredModels(state.status === 'ready' ? state.models : null), model = usableModel(s.aiModel, offered);
  return (
    <>
      <fieldset className="set-row">
        <legend>Assistant</legend>
        {onPlan ? (
          <>
            <p className="empty ai-plan-note">{PLAN_NOTE}</p>
            <p className="empty">
              An API key cannot be used here, as claude.ai lets the page connect to no other site. To use one, open Noise Kitchen
              on <a href={PAGES} target="_blank" rel="noopener noreferrer">GitHub Pages</a>.
            </p>
          </>
        ) : (
          <>
            <p className="ai-key-row">
              <span className="empty">A key is in use until this tab is closed or reloaded.</span>
              <button onClick={() => aiKey.forget()}>Forget the key</button>
            </p>
            <details className="ai-policy-fold">
              <summary>Your key: at your own risk, and how it is handled</summary>
              <KeyPolicy />
            </details>
          </>
        )}
      </fieldset>
      <ModelChoice model={model} offered={offered} onPlan={onPlan} />
      <Toggle label="Web search" value={s.aiWebSearch && !searchRefused} disabled={searchRefused} onChange={v => setSettings({ aiWebSearch: v })}
        help={onPlan ? 'Only with an API key: see the tooltip.' : searchRefused ? 'Not allowed for this key: see the tooltip.'
          : `Lets the assistant search the web for what the app’s guide does not answer, such as music theory or a sound to imitate, and link the pages it used. Each search costs about $${WEB_SEARCH_PRICE} on top of the tokens it reads.`}
        tip={onPlan ? WEB_SEARCH_PLAN : searchRefused ? WEB_SEARCH_REFUSED : WEB_SEARCH_TIP} />
      <Toggle label="Suggest what to do next" value={s.aiNextSteps} onChange={v => setSettings({ aiNextSteps: v })}
        help="Ends each answer with up to three buttons for what to ask next. The assistant writes them with the answer, which adds next to nothing to what it costs." />
      <fieldset className="set-row">
        <legend>Conversation</legend>
        <p className="ai-key-row">
          <span className="empty">Kept in this browser until you clear it, so you can go on after a reload. Open the assistant with the strip at the right edge of the app, or Ctrl+I.</span>
          <ClearConversation />
        </p>
      </fieldset>
    </>
  );
}
