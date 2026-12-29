// Which voices of polyphonic modules may stop computing, because nobody can hear them: everything they make ends in
// a VCA that an envelope holds shut. Pure rules; audio/voiceRest.ts asks them while the rack plays.
import { getDef } from '../modules';
import type { PolyLayout } from './poly';
import { trackOf } from './song';
import type { Cable, Patch } from './types';

/** Whether a module's voice is silent on every output, and stays so until its next gate, as an envelope that has run out is. */
export type IdleTest = (moduleId: string, voice: number) => boolean;

/** One voice of a module. */
export interface VoiceOf { m: string; voice: number }

/** The modules of one track that can rest, and the rule that says which of their voices may do so now. */
export interface RestGroup {
  /** Every voice that rests at some time. */
  readonly voices: readonly VoiceOf[];
  /** The ones of them that may rest while the envelopes are as idle says. */
  resting(idle: IdleTest): ReadonlySet<VoiceOf>;
}

/** The key of the track a module belongs to; modules on no track share one. */
export const restTrack = (moduleId: string) => trackOf(moduleId) ?? '';

/** Finds what can rest in a patch, by track (see restTrack). Tracks where nothing can are left out. */
export function restGroups(p: Patch, layout: PolyLayout): Map<string, RestGroup> {
  const defs = new Map(p.modules.map(m => [m.id, getDef(m.type)]));
  const into = new Map<string, Cable[]>(), outOf = new Map<string, Cable[]>();
  const add = (to: Map<string, Cable[]>, id: string, c: Cable) => { const l = to.get(id); if (l) l.push(c); else to.set(id, [c]); };
  for (const c of p.cables) if (defs.has(c.from.m) && defs.has(c.to.m)) { add(into, c.to.m, c); add(outOf, c.from.m, c); }

  /** The input that lets what comes to an input through. */
  const openerOf = (id: string, input: string) => { const by = defs.get(id)?.openedBy; return typeof by === 'function' ? by(input) : by; };
  /** Whether nothing arrives from a cable in a voice of the module it goes to. */
  const nothingFrom = (c: Cable, voice: number, idle: IdleTest) => {
    const n = layout.voices(c.from.m);
    if (n === 1) return idle(c.from.m, 0); // one signal for every voice
    if (layout.inChannels(c.to.m, c.to.p) === 1) return Array.from({ length: n }, (_, v) => v).every(v => idle(c.from.m, v)); // their sum
    return voice >= n || idle(c.from.m, voice);
  };
  /** Whether a module's voice lets nothing of an input through: the one that opens it is patched, and nothing arrives there. */
  const shut = (id: string, input: string, voice: number, idle: IdleTest) => {
    const opener = openerOf(id, input);
    const cables = opener ? (into.get(id) ?? []).filter(c => c.to.p === opener) : [];
    return cables.length > 0 && cables.every(c => nothingFrom(c, voice, idle));
  };

  const byTrack = new Map<string, VoiceOf[]>();
  for (const { id } of p.modules) {
    const n = layout.voices(id);
    if (!defs.get(id)?.rests || n < 2) continue;
    const key = restTrack(id), list = byTrack.get(key) ?? [];
    for (let voice = 0; voice < n; voice++) list.push({ m: id, voice });
    byTrack.set(key, list);
  }
  return new Map([...byTrack].map(([key, voices]) => {
    const at = new Map(voices.map(v => [`${v.m}:${v.voice}`, v]));
    return [key, {
      voices,
      resting(idle) {
        const found = new Set<VoiceOf>();
        /** Whether what a cable carries from a voice is heard by nobody: it ends at a shut VCA, or in a voice that rests too. */
        const unheard = (c: Cable, voice: number) => {
          const to = layout.inChannels(c.to.m, c.to.p) === 1 ? 0 : voice, next = at.get(`${c.to.m}:${to}`);
          return (!!next && found.has(next)) || (c.to.p !== openerOf(c.to.m, c.to.p) && shut(c.to.m, c.to.p, to, idle));
        };
        // From the VCAs back towards the oscillators, a round at a time. A loop never finds an end, and so never rests
        for (let grew = true; grew;) {
          grew = false;
          for (const v of voices) {
            if (found.has(v) || !(outOf.get(v.m) ?? []).every(c => unheard(c, v.voice))) continue;
            found.add(v);
            grew = true;
          }
        }
        return found;
      },
    } satisfies RestGroup];
  }));
}
