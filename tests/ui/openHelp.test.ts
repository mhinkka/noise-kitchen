// What the help window shows, and where it stands, over a reload of the page.
import { describe, expect, it } from 'vitest';
import { intoView, placedFrom } from '../../src/ui/helpPlace';
import { OpenHelp } from '../../src/ui/openHelp';
import { ViewMemory } from '../../src/ui/viewMemory';

/** A storage in memory. */
const storage = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };

describe('the help window', () => {
  it('shows after a reload what it showed before, without the heading it was opened at', () => {
    const kept = storage(), first = new ViewMemory(() => kept), help = new OpenHelp(first);
    help.open({ view: 'tracks', section: 'Launching clips' });
    first.leave();
    const next = new ViewMemory(() => kept), again = new OpenHelp(next);
    expect(again.now()).toEqual({ view: 'tracks', back: true });
    again.open({ module: 'kit' });
    next.leave();
    const last = new ViewMemory(() => kept), third = new OpenHelp(last);
    expect(third.now()).toEqual({ module: 'kit', back: true });
    third.close();
    last.leave();
    expect(new OpenHelp(new ViewMemory(() => kept)).now()).toBeNull();
  });

  it('closes when the ? of what it shows is pressed again, and shows another instead', () => {
    const help = new OpenHelp(new ViewMemory(storage));
    help.toggle({ view: 'roll' });
    help.toggle({ view: 'drums' });
    expect(help.now()).toEqual({ view: 'drums' });
    help.toggle({ view: 'drums' });
    expect(help.now()).toBeNull();
  });

  it('opens nothing for a guide that is gone, or damaged storage', () => {
    for (const left of ['view:gone', 'nonsense', 7, null]) expect(new OpenHelp({ take: () => left, watch: () => () => {} }).now()).toBeNull();
    expect(placedFrom('x')).toBeNull();
    expect(placedFrom({ x: 1, y: 2, w: -5, h: 'a' })).toEqual({ x: 1, y: 2 });
  });

  it('is moved whole into a window that has become smaller', () => {
    expect(intoView(500, 300, 600)).toBe(-200);
    expect(intoView(-50, 300, 600)).toBe(50);
    expect(intoView(100, 300, 600)).toBe(0);
    expect(intoView(100, 900, 600)).toBe(-100);
  });
});
