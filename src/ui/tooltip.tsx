import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * One tooltip for the whole page. Any element with data-tip (and optionally data-tip-title)
 * gets it on hover after a short delay, or at once on keyboard focus.
 */
export function Tooltip() {
  const [tip, setTip] = useState<{ title: string; text: string; r: DOMRect } | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let timer = 0, cur: HTMLElement | null = null, pressed = false;
    const find = (t: EventTarget | null, x?: number, y?: number) =>
      (t instanceof Element ? t.closest<HTMLElement>('[data-tip]') : null) ??
      // a cable end drawn over a jack should not hide the jack's tooltip
      (x === undefined ? null : document.elementsFromPoint(x, y!).map(e => e.closest<HTMLElement>('[data-jack]')).find(Boolean) ?? null);
    const show = (el: HTMLElement) => setTip({ title: el.dataset.tipTitle ?? '', text: el.dataset.tip ?? '', r: el.getBoundingClientRect() });
    const hide = () => { clearTimeout(timer); cur = null; setTip(null); };
    const over = (e: PointerEvent) => {
      const el = find(e.target, e.clientX, e.clientY);
      if (el === cur) return;
      hide();
      if (!el || pressed || e.pointerType === 'touch') return;
      cur = el;
      timer = window.setTimeout(() => show(el), 550);
    };
    const down = () => { pressed = true; hide(); };
    const up = () => { pressed = false; };
    const focus = (e: FocusEvent) => {
      const el = find(e.target);
      if (el && (e.target as Element).matches(':focus-visible')) { cur = el; show(el); }
    };
    addEventListener('pointerover', over);
    addEventListener('pointerdown', down, true);
    addEventListener('pointerup', up, true);
    addEventListener('focusin', focus);
    addEventListener('focusout', hide);
    addEventListener('scroll', hide, true);
    addEventListener('keydown', hide);
    return () => {
      clearTimeout(timer);
      removeEventListener('pointerover', over);
      removeEventListener('pointerdown', down, true);
      removeEventListener('pointerup', up, true);
      removeEventListener('focusin', focus);
      removeEventListener('focusout', hide);
      removeEventListener('scroll', hide, true);
      removeEventListener('keydown', hide);
    };
  }, []);

  // Place below the control, or above it when there is no room, kept inside the window
  useLayoutEffect(() => {
    if (!tip || !box.current) { setPos(null); return; }
    const b = box.current.getBoundingClientRect(), r = tip.r, m = 8;
    const x = Math.min(Math.max(m, r.left + r.width / 2 - b.width / 2), innerWidth - b.width - m);
    const below = r.bottom + m;
    const y = below + b.height < innerHeight - m ? below : Math.max(m, r.top - b.height - m);
    setPos({ x, y });
  }, [tip]);

  if (!tip || !tip.text) return null;
  return (
    <div ref={box} className="tip" role="tooltip" style={pos ? { left: pos.x, top: pos.y } : { visibility: 'hidden', left: 0, top: 0 }}>
      {tip.title && <b>{tip.title}</b>}
      <span>{tip.text}</span>
    </div>
  );
}
