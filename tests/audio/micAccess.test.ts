// Why the microphone cannot be used, by what is known of it.
import { afterEach, expect, it, vi } from 'vitest';
import { micTrouble, NO_MIC } from '../../src/audio/micAccess';

it('says what is in the way, and nothing while nothing is known to be', () => {
  expect(micTrouble({ permission: 'none', forbidden: false })).toBe(NO_MIC);
  expect(micTrouble({ permission: 'ask', forbidden: true })).toContain('inside another page');
  expect(micTrouble({ permission: 'blocked', forbidden: false, inputs: 0 })).toContain('settings for this site');
  expect(micTrouble({ permission: 'allowed', forbidden: false, inputs: 0 })).toContain('is connected');
  for (const permission of ['ask', 'unknown', 'allowed', null] as const) expect(micTrouble({ permission, forbidden: false, inputs: permission === 'allowed' ? 1 : undefined })).toBeNull();
});

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

/** The microphone in a page inside another whose policy keeps it back, in Chrome. claude: whether that is claude.ai. */
async function framed(claude: boolean) {
  const win = { top: {}, self: {}, ...(claude ? { claude: { use: () => null } } : {}) };
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', { featurePolicy: { features: () => ['microphone'], allowsFeature: () => false } });
  vi.stubGlobal('navigator', {
    mediaDevices: { getUserMedia: async () => { throw new DOMException('no', 'NotAllowedError'); }, enumerateDevices: async () => [] },
    permissions: { query: async () => ({ state: 'denied', addEventListener: () => {} }) },
  });
  const { micAccess } = await import('../../src/audio/micAccess'), { openMicrophone } = await import('../../src/audio/microphone');
  micAccess.status();
  await new Promise(r => setTimeout(r));
  return { micAccess, openMicrophone };
}

it('is not greyed out on claude.ai until it was tried, as only that makes claude.ai ask', async () => {
  const { micAccess, openMicrophone } = await framed(true);
  expect(micAccess.status()).toEqual({ permission: 'ask', trouble: null });
  await openMicrophone(true).catch(() => {});
  await new Promise(r => setTimeout(r));
  expect(micAccess.status().trouble).toContain('Permissions menu');
});

it('is greyed out at once in any other page that keeps it back', async () => {
  expect((await framed(false)).micAccess.status().trouble).toContain('inside another page');
});
