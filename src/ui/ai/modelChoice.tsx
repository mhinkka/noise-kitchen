// Choosing the assistant's model in Settings, from all that the account can use, the newest of each line first, and how hard it thinks.
import { aboutModel, EFFORTS, keepsData, modelGroups, type ClaudeModel } from '../../core/ai/models';
import { costText, typicalCost } from '../../core/ai/cost';
import { Choice } from '../settingRows';
import { setSettings, useSettings } from '../settings';

/** Where Anthropic tells the prices of all models. */
const PRICES = 'https://claude.com/pricing#api';

/** A day the API gives, as the user writes days; '' when it gives none. */
const dayOf = (at: string) => (Number.isNaN(Date.parse(at)) ? '' : new Date(at).toLocaleDateString(undefined, { dateStyle: 'medium' }));

/** What a typical answer costs with a model, for the list. */
function answerCost(m: ClaudeModel) {
  const cost = typicalCost(m);
  return cost === null ? 'price not known' : `about ${costText(cost)} an answer`;
}

/** The entries of one group of the list. On a plan nothing is paid by the answer, so no cost is told. */
const options = (models: readonly ClaudeModel[], onPlan: boolean) => models.map(m => (
  <option key={m.id} value={m.id}>{[m.name + (m.retires === undefined ? '' : ' (going away)'), ...(onPlan ? [] : [answerCost(m)])].join(' · ')}</option>
));

/** What the model chosen costs, with an API key. */
function Price({ model: { price } }: { model: ClaudeModel }) {
  if (price) return <>Costs ${price.input} per million tokens read and ${price.output} per million written. </>;
  return <>The app does not know its price, so the costs shown leave it out: see <a href={PRICES} target="_blank" rel="noopener noreferrer">Anthropic’s prices</a>. </>;
}

/** The two choices. model: the one in use; offered: all there are; onPlan: the assistant uses the user's Claude plan. */
export function ModelChoice({ model, offered, onPlan }: { model: ClaudeModel; offered: readonly ClaudeModel[]; onPlan: boolean }) {
  const { aiEffort } = useSettings(), effort = EFFORTS.find(e => e.id === aiEffort)!, { newest, older } = modelGroups(offered);
  return (
    <>
      <fieldset className="set-row">
        <legend>Model</legend>
        <p className="empty">
          {aboutModel(model)} {onPlan ? 'If your plan does not offer it, claude.ai answers with one it does.' : <Price model={model} />}
          {model.retires !== undefined && `Anthropic takes it out of use${dayOf(model.retires) ? ` on ${dayOf(model.retires)}` : ' before long'}. `}
          {!onPlan && keepsData(model) && 'For this model Anthropic keeps what is sent for 30 days, and an account set to keep nothing may not be able to use it. '}
          {!model.can.compaction && 'It cannot summarise a long conversation: clear the conversation when it grows long.'}
        </p>
        <select className="ai-model" aria-label="Model" value={model.id} onChange={e => setSettings({ aiModel: e.target.value })}>
          {older.length ? <><optgroup label="Newest">{options(newest, onPlan)}</optgroup><optgroup label="Older and other">{options(older, onPlan)}</optgroup></> : options(newest, onPlan)}
        </select>
        {!onPlan && <p className="empty ai-model-list">These are the models your key can use, as Anthropic listed them when you gave the key. The cost is an estimate for comparing them: the same typical answer, one that changes something in a song, at each model’s price. A model that thinks longer costs more than that, and so do a higher effort and a long conversation. What each of your answers cost is shown under it.</p>}
      </fieldset>
      {model.can.effort && (
        <Choice label="Effort" value={effort.id} options={EFFORTS.map(e => ({ id: e.id, label: e.label }))} onChange={v => setSettings({ aiEffort: v })}
          help={`How long the assistant thinks before it answers. ${effort.about}`} />
      )}
    </>
  );
}
