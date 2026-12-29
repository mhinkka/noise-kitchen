// Settings that must survive a reload: they are written to the browser's storage and read back.
import { beforeEach, describe, expect, it, vi } from 'vitest';

/** A minimal in-memory localStorage, as Node has none by default. */
let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  globalThis.localStorage = {
    getItem: k => store.get(k) ?? null, setItem: (k, v) => void store.set(k, String(v)), removeItem: k => void store.delete(k),
    clear: () => store.clear(), key: i => [...store.keys()][i] ?? null, get length() { return store.size; },
  } as Storage;
});

/** The settings store as a fresh page load sees it: it reads storage once, when it loads. */
const reload = () => { vi.resetModules(); return import('../../src/ui/settings'); };

describe('app settings', () => {
  it('start with the usual cables and colours, and keep those of your own across a reload', async () => {
    const { CABLE_COLORS } = await import('../../src/core/cableColors'), first = await reload();
    expect(first.getSettings()).toMatchObject({ showCables: true, cableOpacity: 0.85, cablePalette: CABLE_COLORS, trackPalette: CABLE_COLORS });
    first.setSettings({ showCables: false, cableOpacity: 0.4, cablePalette: ['#101010', '#202020', '#303030'] });
    // The tracks have colours of their own
    const second = await reload();
    expect(second.getSettings()).toMatchObject({ showCables: false, cableOpacity: 0.4, cablePalette: ['#101010', '#202020', '#303030'], trackPalette: CABLE_COLORS });
    second.setSettings({ trackPalette: ['#404040', '#505050'] });
    expect((await reload()).getSettings()).toMatchObject({ trackPalette: ['#404040', '#505050'], cablePalette: ['#101010', '#202020', '#303030'] });
  });

  it('let recordings start automatically for who had the metronome always on, which it went with', async () => {
    for (const [saved, recordAuto] of [[{ metronomeAlways: true }, true], [{ metronome: false, metronomeAlways: true }, false], [{ metronomeAlways: true, recordAuto: false }, false], [{}, false]] as const) {
      store.set('modsynth.settings.v1', JSON.stringify(saved));
      expect((await reload()).getSettings()).toMatchObject({ recordAuto });
    }
  });

  it('switch starting automatically and punching in off by each other', async () => {
    store.set('modsynth.settings.v1', JSON.stringify({ punchIn: true, recordAuto: true }));
    const s = await reload(), now = () => [s.getSettings().punchIn, s.getSettings().recordAuto];
    expect(now()).toEqual([true, false]);
    s.setSettings({ recordAuto: true });
    expect(now()).toEqual([false, true]);
    s.setSettings({ punchIn: true });
    expect(now()).toEqual([true, false]);
    s.setSettings({ punchIn: false });
    expect(now()).toEqual([false, false]);
  });

  it('leave the count-in off for who had the metronome off, before it had a switch of its own', async () => {
    store.set('modsynth.settings.v1', JSON.stringify({ metronome: false }));
    expect((await reload()).getSettings()).toMatchObject({ metronome: false, countIn: false, countInBars: 1 });
  });

  it('are put right when what was saved is out of range or damaged', async () => {
    const { CABLE_COLORS } = await import('../../src/core/cableColors');
    store.set('modsynth.settings.v1', JSON.stringify({ cableOpacity: 7, cablePalette: ['red'] }));
    expect((await reload()).getSettings()).toMatchObject({ cableOpacity: 1, cablePalette: CABLE_COLORS });
    store.set('modsynth.settings.v1', JSON.stringify({ cableOpacity: 'x' }));
    expect((await reload()).getSettings().cableOpacity).toBe(0.85);
  });
});

describe('export settings', () => {
  it('keep the length and the start-stopped choice, within range', async () => {
    const { loadExportSettings, saveExportSettings } = await import('../../src/ui/exportSettings');
    expect(loadExportSettings()).toEqual({ seconds: 30, startStopped: true });
    saveExportSettings({ seconds: 90, startStopped: false });
    expect(loadExportSettings()).toEqual({ seconds: 90, startStopped: false });
    store.set('modsynth.export.v1', JSON.stringify({ seconds: 99999, startStopped: 'yes' }));
    expect(loadExportSettings()).toEqual({ seconds: 600, startStopped: true });
  });
});
