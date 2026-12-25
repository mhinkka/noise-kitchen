// How the app makes recordings of clips and tracks (audio/bouncer.ts): rendered at the rate the song plays with, and kept among the samples of this browser.
import type { BounceWork } from '../../audio/bouncer';
import type { Engine } from '../../audio/Engine';
import { renderAlone } from '../../audio/offline';
import { keepTake } from './audioTakes';

/** The work for the app's engine. */
export const bounceWork = (engine: () => Engine): BounceWork => ({
  render: (part, onProgress, cancelled) => renderAlone(part, { sampleRate: engine().ctx.sampleRate, onProgress, cancelled }),
  keep: (name, wav) => keepTake(engine().ctx, name, wav),
});
