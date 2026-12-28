// What the views remember over a reload of the page: where they are scrolled to, and what they show. Kept for the tab only (sessionStorage),
// so that a new tab starts afresh. Written once, as the page goes away; each thing is given back once, to the first that asks.
import { useEffect, useLayoutEffect, type RefObject } from 'react';
import { useLatest } from './hooks';

const KEY = 'modsynth.view.v1';

/** The memory: what the last page left, and who tells what to leave for the next. */
export class ViewMemory {
  readonly #left: Map<string, unknown>;
  readonly #tellers = new Map<string, () => unknown>();

  constructor(private readonly storage: () => Pick<Storage, 'getItem' | 'setItem'>) {
    let raw: unknown;
    try { raw = JSON.parse(this.storage().getItem(KEY) ?? '{}'); } catch { /* storage unavailable or damaged */ }
    this.#left = new Map(raw && typeof raw === 'object' ? Object.entries(raw) : []);
  }

  /** What the last page left under a name; undefined after the first time. */
  take(name: string): unknown {
    const v = this.#left.get(name);
    this.#left.delete(name);
    return v;
  }

  /** Asks tell for the value to leave under a name, once the page goes away. Returns a function that ends it. */
  watch(name: string, tell: () => unknown): () => void {
    this.#tellers.set(name, tell);
    return () => { if (this.#tellers.get(name) === tell) this.#tellers.delete(name); };
  }

  /** Leaves everything for the next page. What nobody took is left again, as for a view that was not opened. */
  leave() {
    const all = { ...Object.fromEntries(this.#left), ...Object.fromEntries([...this.#tellers].map(([n, tell]) => [n, tell()])) };
    try { this.storage().setItem(KEY, JSON.stringify(all)); } catch { /* storage unavailable */ }
  }
}

/** The app's one memory of its views. */
export const viewMemory = new ViewMemory(() => sessionStorage);

/** A text the last page left, or undefined. */
export const keptText = (name: string) => { const v = viewMemory.take(name); return typeof v === 'string' ? v : undefined; };
/** A list of texts the last page left. */
export const keptTexts = (name: string) => { const v = viewMemory.take(name); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; };

/** What belongs to one thing shown, such as a clip, as it means nothing for another. */
export interface LeftOf { of: string; value: unknown }
/** What the last page left with useLeft for this very thing, to be checked by who reads it, or undefined. */
export const keptOf = (name: string, of: string): unknown => { const v = viewMemory.take(name) as Partial<LeftOf> | null | undefined; return v?.of === of ? v.value : undefined; };

/** Leaves a value for the next page, as it is when this one goes away. Read it back with keptText, keptTexts or keptOf. */
export function useLeft(name: string, value: string | readonly string[] | LeftOf | null) {
  const latest = useLatest(value);
  useEffect(() => viewMemory.watch(name, () => latest.current), [name, latest]);
}

/** Where something is scrolled to. of: what it showed then, as the place means nothing for something else. */
interface Place { of: string; x: number; y: number }

/** For how long after it first shows a view is held at its place while its contents grow, in ms. */
const SETTLE_MS = 3000;
/** What ends that at once: the user's own hand. */
const BY_HAND = ['wheel', 'pointerdown', 'touchstart', 'keydown'] as const;

/**
 * Scrolls an element back to where it was before the page was loaded again. of: what it shows, such as a track; there: whether the element
 * is drawn. Use it after the effects that scroll the element themselves as it opens.
 */
export function useKeptScroll(ref: RefObject<HTMLElement>, name: string, of = '', there = true) {
  const showing = useLatest(of);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!there || !el) return;
    const left = viewMemory.take(`scroll:${name}`) as Partial<Place> | undefined;
    let want = left && left.of === showing.current && Number.isFinite(left.x) && Number.isFinite(left.y) ? { x: left.x!, y: left.y! } : null;
    let at = { x: el.scrollLeft, y: el.scrollTop }, timer: ReturnType<typeof setTimeout> | undefined;
    const drop = () => { want = null; };
    /** Goes to the place, or as near as the contents allow until they have grown. Hidden, it cannot be scrolled yet. */
    const go = () => {
      if (!want || !el.clientHeight) return;
      el.scrollTo({ left: want.x, top: want.y, behavior: 'instant' });
      if (Math.abs(el.scrollLeft - want.x) < 2 && Math.abs(el.scrollTop - want.y) < 2) drop(); else timer ??= setTimeout(drop, SETTLE_MS);
    };
    const scrolled = () => { if (el.clientHeight) at = { x: el.scrollLeft, y: el.scrollTop }; };
    go();
    scrolled();
    const sizes = new ResizeObserver(go);
    if (want) [el, ...el.children].forEach(x => sizes.observe(x));
    el.addEventListener('scroll', scrolled, { passive: true });
    BY_HAND.forEach(k => el.addEventListener(k, drop, { passive: true }));
    const unwatch = viewMemory.watch(`scroll:${name}`, () => ({ of: showing.current, ...(want ?? at) }));
    return () => {
      clearTimeout(timer);
      sizes.disconnect();
      el.removeEventListener('scroll', scrolled);
      BY_HAND.forEach(k => el.removeEventListener(k, drop));
      unwatch();
    };
  }, [ref, name, there, showing]);
}
