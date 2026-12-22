// Share links: a whole patch packed into the address after "#".
import { describe, expect, it } from 'vitest';
import { isShareHash, readShareHash, shareUrl } from '../../src/core/shareLink';
import { PRESETS } from '../../src/presets';
import { setBypass } from '../../src/core/bypass';
import { voicePatch } from '../fixtures';

const BASE = 'https://example.test/synth/';
/** The "#…" part of a share link. */
const hashOf = (url: string) => url.slice(url.indexOf('#'));

describe('share links', () => {
  it('open exactly the patch and name they were made from', async () => {
    const p = setBypass(voicePatch(), ['vcf'], true);
    const url = await shareUrl(p, 'My voice', BASE);
    expect(url.startsWith(BASE + '#pz')).toBe(true);
    expect(await readShareHash(hashOf(url))).toEqual({ name: 'My voice', patch: p });
  });

  it('round-trip every preset, sub-patches included', async () => {
    // Side by side: one after another, each would wait for its turn at packing while other tests keep the computer busy
    await Promise.all(PRESETS.map(async preset => {
      const back = await readShareHash(hashOf(await shareUrl(preset.patch, preset.name, BASE)));
      expect(back?.patch, preset.name).toEqual(preset.patch);
    }));
  });

  it('leave out knobs at their default, so links stay short', async () => {
    const short = await shareUrl(voicePatch(), 'x', BASE);
    expect(short.length).toBeLessThan(600);
  });

  it('are recognised by their prefix', () => {
    expect(isShareHash('#pzabc')).toBe(true);
    expect(isShareHash('#pjabc')).toBe(true);
    expect(isShareHash('#section')).toBe(false);
    expect(isShareHash('')).toBe(false);
  });

  it('give null for damaged or empty links rather than throwing', async () => {
    const url = await shareUrl(voicePatch(), 'x', BASE);
    expect(await readShareHash(hashOf(url).slice(0, 20))).toBeNull();
    expect(await readShareHash('#pz!!!')).toBeNull();
    expect(await readShareHash('#nothing')).toBeNull();
    const empty = await shareUrl({ modules: [], cables: [] }, 'x', BASE);
    expect(await readShareHash(hashOf(empty))).toBeNull();
  });

  it('carry the instrument’s description', async () => {
    const p = { ...voicePatch(), name: 'My voice', desc: 'Play it softly.' };
    const back = await readShareHash(hashOf(await shareUrl(p, 'My voice', BASE)));
    expect(back?.patch.desc).toBe('Play it softly.');
  });
});
