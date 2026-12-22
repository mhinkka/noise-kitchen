// Asks Claude on the user's own Claude plan (an Asker for the loop): one call of the artifact runtime's `sample` per question, which runs the
// rounds of tools itself, calling the app's tools as functions of the page. Its use counts toward the plan's usage limits; it reports no
// tokens, so the answer shows no cost. It keeps no conversation, so each question sends the conversation so far as text (planRules.ts).
// See decision 55.
import type { Attached } from '../../core/ai/attachments';
import { base64ToBytes } from '../../core/base64';
import type { ClaudeModel, Effort } from '../../core/ai/models';
import { madeUpWord } from '../../core/ai/madeUpWord';
import { fitTool, guidanceIn, guidanceRule, planInstructions, planOutcome, planTurns, type ApiTool } from '../../core/ai/planRules';
import type { Asker, Turn } from './assistantLoop';
import type { Sampler, SampleOptions, SampleTool } from './claudePlan';

/** What one question is asked with, read afresh for each. */
export interface PlanAskSettings { model: ClaudeModel; effort: Effort; system: string; tools: readonly ApiTool[]; maxTools: number; maxPictures: number }

/** The pictures among files, as the runtime takes them. */
const picturesOf = (files: readonly Attached[]) => files.flatMap(f => (f.kind === 'picture' ? [new Blob([base64ToBytes(f.data)], { type: f.type })] : []));

/** The runtime's tier for a model, used when the model itself cannot answer for this user. */
const tierOf = (m: ClaudeModel): SampleOptions['modelTier'] => (m.id.includes('opus') ? 'complex' : m.id.includes('haiku') ? 'quick' : 'default');

/** The most characters of guidance and the result it goes with: the runtime refuses results over 32 KB. */
const MAX_WITH_GUIDANCE = 28_000;

/** What the runtime rejects with. */
interface Rejection { code?: unknown; message?: unknown; text?: unknown; reason?: unknown }

/** Asks on the plan (Strategy). lost: called when the plan cannot be used in this view any more. */
export class PlanAsker implements Asker {
  constructor(private readonly sample: Sampler, private readonly settings: () => PlanAskSettings, private readonly lost: () => void) {}

  async answer(turn: Turn): Promise<void> {
    const s = this.settings(), word = madeUpWord();
    // whole: all the answer has written, every round of it; kept: how much of it is in the answer's parts already
    let whole = '', kept = 0;
    const keep = () => { turn.text(whole.slice(kept)); kept = whole.length; };
    // The runtime may run several calls of a round at once; the app's run one after another, as each may change what the next reads
    let queue: Promise<unknown> = Promise.resolve();
    const fitted = s.tools.slice(0, s.maxTools).map(fitTool);
    // They go with this question only: what is kept of it for later ones is their names
    const all = picturesOf(turn.files), images = all.slice(0, s.maxPictures);
    if (all.length > images.length) turn.note(images.length ? `Only the first ${images.length} pictures could be sent.` : 'Pictures cannot be sent to the assistant here, so it answers without them.');
    if (turn.files.some(f => f.kind === 'pdf')) turn.note('PDF files can be read only with a Claude API key, so the assistant answers without them.');
    const tools: SampleTool[] = fitted.map(t => ({
      name: t.name, description: t.description, inputSchema: t.inputSchema,
      execute: input => {
        const run = queue.then(async () => {
          keep();
          const r = await turn.tool(t.name, input);
          const said = turn.guidance(MAX_WITH_GUIDANCE - r.text.length);
          if (said) turn.api.push({ role: 'user', content: [said.files, said.text].filter(Boolean).join('\n\n') });
          // What is attached stands before the tag: only the words are the user speaking
          const text = said ? r.text + (said.files && `\n\n${said.files}`) + guidanceIn(word, said.text) : r.text;
          // Thrown, the text reaches Claude as an error to correct, and the answer goes on
          if (r.error) throw new Error(text);
          return text;
        });
        queue = run.catch(() => undefined);
        return run;
      },
    }));
    try {
      const r = await this.sample(planTurns(`${planInstructions(s.system, fitted)}\n\n${guidanceRule(word)}`, turn.shown, turn.question, turn.appState), {
        signal: turn.signal, tools, model: s.model.id, modelTier: tierOf(s.model), effort: s.effort,
        ...(images.length ? { images } : {}),
        onText: ({ text }) => { whole = text; turn.streaming(text.slice(kept)); },
      });
      whole = r.text;
      keep();
      // Kept as text, so that the conversation goes on with the key too
      if (r.text.trim()) turn.api.push({ role: 'assistant', content: r.text });
      if (r.truncated) turn.note('The answer was cut off at its greatest length. Ask for less at a time.');
    } catch (e) {
      const f = (e && typeof e === 'object' ? e : {}) as Rejection;
      const code = typeof f.code === 'string' ? f.code : 'upstream_error';
      // For whoever looks into it: the message is for developers, and the user is told what the code means
      if (code !== 'cancelled') console.warn(`The assistant's question failed: ${code}`, f.message);
      // A refusal withdraws what was written; otherwise what came before the failure stays
      if (code === 'refused') turn.withdraw();
      else if (typeof f.text === 'string' && f.text.length >= kept) { whole = f.text; keep(); }
      else turn.streaming('');
      const o = planOutcome({ code, reason: typeof f.reason === 'string' ? f.reason : undefined });
      if (o.lost) this.lost();
      turn.note(o.text, o.problem);
    }
  }
}
