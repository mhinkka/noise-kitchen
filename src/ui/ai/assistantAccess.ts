// Which way the assistant asks Claude, if any: with the API key the user gave, or on their Claude plan where the app runs on claude.ai. A key
// given wins, as the user chose it. Nothing of the assistant is shown, nor any request made, while neither is there. See decisions 3 and 55.
import { useSyncExternalStore } from 'react';
import { aiKey } from './aiKey';
import { claudePlan } from './claudePlan';

/** How the assistant asks Claude now: with the key, on the plan, or not at all (the assistant is hidden). */
export type AssistantWay = 'key' | 'plan' | null;

/** The way the assistant asks now. */
export const assistantWay = (): AssistantWay => (aiKey.on ? 'key' : claudePlan.sampler ? 'plan' : null);

/** Which of the files that Claude looks at itself can be sent the way it is asked now. */
export interface Takes { pictures: boolean; pdf: boolean }

/** What can be attached now: on the plan no PDF files, and pictures only where claude.ai lets the page send them. */
export function takesNow(): Takes {
  const plan = claudePlan.state;
  return assistantWay() === 'plan' ? { pictures: plan.status === 'ready' && plan.maxPictures > 0, pdf: false } : { pictures: true, pdf: true };
}

/** Calls fn when the key or the plan changes; returns the call that stops it. */
const subscribe = (fn: () => void) => {
  const a = aiKey.subscribe(fn), b = claudePlan.subscribe(fn);
  return () => { a(); b(); };
};

/** The way the assistant asks now, redrawn when it changes. */
export const useAssistantWay = () => useSyncExternalStore(subscribe, assistantWay);
