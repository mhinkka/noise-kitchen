// Envelopes drawn with points, as MULTI has for volume and pan: a value that moves in straight lines from point to point after a note starts.
// A held note waits at one of the points, if one is marked, and a part may repeat. Pure rules.
import { clamp } from './params';

/** points: seconds after the note starts, and the value there, in order. hold: the point where a held note waits. loop: the points between which it repeats. */
export interface Envelope { points: readonly (readonly [secs: number, value: number])[]; hold?: number; loop?: readonly [from: number, to: number] }

/** The most points of an envelope. */
export const MAX_POINTS = 12;
/** The least time between two points, and the last moment one can be at, in seconds. */
const APART = 0.001, LONGEST = 60;

/** An envelope read back, with its values kept from low to high; undefined for anything without two points. */
export function sanitizeEnvelope(x: unknown, low: number, high: number): Envelope | undefined {
  const e = x as Envelope | null;
  if (!e || !Array.isArray(e.points)) return undefined;
  const points: [number, number][] = [];
  for (const p of e.points as unknown[]) {
    if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1]) || points.length === MAX_POINTS) continue;
    const after = points.length ? points[points.length - 1][0] + APART : 0;
    points.push([points.length ? clamp(p[0], after, Math.max(after, LONGEST)) : 0, clamp(p[1], low, high)]);
  }
  if (points.length < 2) return undefined;
  const isPoint = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < points.length;
  const loop = Array.isArray(e.loop) && isPoint(e.loop[0]) && isPoint(e.loop[1]) && e.loop[0] < e.loop[1] ? [e.loop[0], e.loop[1]] as const : undefined;
  return { points, ...(isPoint(e.hold) ? { hold: e.hold } : {}), ...(loop ? { loop } : {}) };
}

const timeOf = (e: Envelope, i: number) => e.points[i][0];
/** The moment of the last point. */
export const envelopeEnd = (e: Envelope) => timeOf(e, e.points.length - 1);

/** The value at a place in the envelope, in seconds from its start. */
export function envelopeValue(e: Envelope, at: number): number {
  const i = e.points.findIndex(p => p[0] > at);
  if (i < 0) return e.points[e.points.length - 1][1];
  if (i === 0) return e.points[0][1];
  const [t0, v0] = e.points[i - 1], [t1, v1] = e.points[i];
  return v0 + ((v1 - v0) * (at - t0)) / (t1 - t0);
}

/** The place where a note waits while held, or goes round, seen from a place in the envelope. */
function ahead(e: Envelope, at: number, held: boolean) {
  const wait = held && e.hold !== undefined && timeOf(e, e.hold) >= at ? timeOf(e, e.hold) : Infinity;
  // Let go, a loop that ends where the note waited is left, as trackers do
  const round = e.loop && timeOf(e, e.loop[1]) >= at && (held || e.hold !== e.loop[1]) ? { from: timeOf(e, e.loop[0]), to: timeOf(e, e.loop[1]) } : undefined;
  return wait <= (round?.to ?? Infinity) ? { wait } : { wait: Infinity, round };
}

/** The place in the envelope some seconds after it was at another. held: whether the note is. */
export function envelopeAfter(e: Envelope, at: number, secs: number, held: boolean): number {
  const { wait, round } = ahead(e, at, held), to = at + secs;
  if (round && to >= round.to) return round.from + ((to - round.to) % (round.to - round.from));
  return Math.min(to, wait, envelopeEnd(e));
}

/** A straight stretch of an envelope: it takes some seconds to reach a value, and then may jump to another, where a loop goes round. */
export interface Stretch { secs: number; value: number; jump?: number }

/** Walks along an envelope from a place in it, one stretch at a time (an iterator). */
export class EnvelopeWalk {
  constructor(private readonly env: Envelope, private at: number, private readonly held: boolean) {}
  /** The next stretch, or null where it waits or ends. */
  next(): Stretch | null {
    const { env, at } = this, { wait, round } = ahead(env, at, this.held);
    const to = Math.min(env.points.find(p => p[0] > at)?.[0] ?? Infinity, wait, round?.to ?? Infinity);
    if (to === Infinity || (to === at && !round)) return null;
    this.at = to === round?.to ? round.from : to;
    return { secs: to - at, value: envelopeValue(env, to), ...(to === round?.to ? { jump: envelopeValue(env, this.at) } : {}) };
  }
  /** Whether it has reached the last point, rather than waiting on the way. */
  get ended() { return this.at >= envelopeEnd(this.env); }
}

// ── Changing one ──────────────────────────────────────────────────

/** The envelope a new one starts as: it holds the value of rest while the note is held. */
export const plainEnvelope = (value: number, end: number): Envelope => ({ points: [[0, value], [0.5, value], [1.5, end]], hold: 1 });

const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** Moves a point, which stays between its neighbours; the first stays at the start. */
export function movePoint(e: Envelope, i: number, secs: number, value: number): Envelope {
  const low = i ? timeOf(e, i - 1) + APART : 0, high = i === 0 ? 0 : i + 1 < e.points.length ? timeOf(e, i + 1) - APART : LONGEST;
  const p = [round3(clamp(secs, low, Math.max(low, high))), round3(value)] as const;
  return { ...e, points: e.points.map((x, k) => (k === i ? p : x)) };
}

/** The hold and the loop after the points were renumbered; a loop with an end gone is no more. */
function renumbered(e: Envelope, points: Envelope['points'], to: (i: number) => number | undefined): Envelope {
  const hold = e.hold === undefined ? undefined : to(e.hold), a = e.loop && to(e.loop[0]), b = e.loop && to(e.loop[1]);
  return { points, ...(hold === undefined ? {} : { hold }), ...(a !== undefined && b !== undefined && a < b ? { loop: [a, b] as const } : {}) };
}

/** Puts a point in at some seconds. The answer also says which it is; null where there is no room for one. */
export function addPoint(e: Envelope, secs: number, value: number): { env: Envelope; index: number } | null {
  if (e.points.length >= MAX_POINTS || e.points.some(p => Math.abs(p[0] - secs) < 2 * APART) || secs > LONGEST) return null;
  const index = e.points.filter(p => p[0] < secs).length;
  const points = [...e.points.slice(0, index), [round3(secs), round3(value)] as const, ...e.points.slice(index)];
  return { env: renumbered(e, points, i => (i >= index ? i + 1 : i)), index };
}

/** Takes a point out; the first one and the last two stay. */
export function removePoint(e: Envelope, i: number): Envelope {
  if (i <= 0 || e.points.length <= 2) return e;
  return renumbered(e, e.points.filter((_, k) => k !== i), k => (k === i ? undefined : k > i ? k - 1 : k));
}
