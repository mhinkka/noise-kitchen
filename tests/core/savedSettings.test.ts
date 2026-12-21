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
  it('keep the cable switch and opacity across a reload', async () => {
    (await reload()).setSettings({ showCables: false, cableOpacity: 0.4 });
    const s = (await reload()).getSettings();
    expect(s.showCables).toBe(false);
    expect(s.cableOpacity).toBe(0.4);
  });

  it('show cables at the usual opacity by default, and keep a saved opacity within range', async () => {
    expect((await reload()).getSettings()).toMatchObject({ showCables: true, cableOpacity: 0.85 });
    store.set('modsynth.settings.v1', JSON.stringify({ cableOpacity: 7 }));
    expect((await reload()).getSettings().cableOpacity).toBe(1);
    store.set('modsynth.settings.v1', JSON.stringify({ cableOpacity: 'x' }));
    expect((await reload()).getSettings().cableOpacity).toBe(0.85);
  });
});

describe('cable palette', () => {
  it('starts as the default colours, and keeps one of your own across a reload', async () => {
    const { CABLE_COLORS } = await import('../../src/core/patch');
    expect((await reload()).getSettings().cablePalette).toEqual(CABLE_COLORS);
    (await reload()).setSettings({ cablePalette: ['#101010', '#202020', '#303030'] });
    expect((await reload()).getSettings().cablePalette).toEqual(['#101010', '#202020', '#303030']);
    // The tracks have colours of their own
    expect((await reload()).getSettings().trackPalette).toEqual(CABLE_COLORS);
    (await reload()).setSettings({ trackPalette: ['#404040', '#505050'] });
    expect((await reload()).getSettings()).toMatchObject({ trackPalette: ['#404040', '#505050'], cablePalette: ['#101010', '#202020', '#303030'] });
  });

  it('falls back to the default colours when the saved one is damaged', async () => {
    const { CABLE_COLORS } = await import('../../src/core/patch');
    store.set('modsynth.settings.v1', JSON.stringify({ cablePalette: ['#101010'] }));
    expect((await reload()).getSettings().cablePalette).toEqual(CABLE_COLORS);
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
