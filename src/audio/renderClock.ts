// Runs the module clock during an offline render. Modules schedule what comes next at every tick, so the renderer must
// not run ahead of them. Most browsers let an offline context pause for each tick. Firefox does not: there, a small
// worklet holds the renderer back until the tick it asked for has been made.

/** Makes the tick due at time t, in seconds. Returns whether to go on; after false, no more ticks are made. */
export type RenderTick = (t: number) => boolean;

/** Renders ctx to its end, with a tick at the start and then every `step` seconds. What a tick throws ends the render. */
export async function renderWithClock(ctx: OfflineAudioContext, step: number, tick: RenderTick): Promise<AudioBuffer> {
  let failed: { error: unknown } | undefined;
  const safely: RenderTick = t => {
    try { return tick(t); } catch (error) { failed = { error }; return false; }
  };
  const buf = await (typeof ctx.suspend === 'function' ? pausing : paced)(ctx, step, safely);
  if (failed) throw failed.error;
  return buf;
}

/** Strategy for browsers whose offline context can pause: each pause makes its tick, and books the next pause. */
function pausing(ctx: OfflineAudioContext, step: number, tick: RenderTick) {
  const pauseAt = (t: number) => {
    if (t * ctx.sampleRate >= ctx.length - 1) return; // at the very end there is nothing left to pause for
    void ctx.suspend(t).then(() => {
      if (tick(t)) pauseAt(t + step);
      void ctx.resume();
    });
  };
  if (tick(0)) pauseAt(step);
  return ctx.startRendering();
}

/** How far past a tick the renderer may go before the next one is made, in steps: less than modules schedule ahead. */
const SLACK = 2;

/**
 * The worklet that holds the renderer back. It asks for a tick at every step, and is told how far it may go. Past that it
 * waits a little in every block. It must not wait for the answer itself, as messages only arrive between blocks: so the
 * waits grow the further it gets.
 */
const PACER = `registerProcessor('render-pacer', class extends AudioWorkletProcessor {
  constructor() { super(); this.may = 0; this.next = 0; this.step = 0; this.port.onmessage = e => { this.may = e.data.may; this.step = e.data.step; }; }
  process() {
    if (currentTime >= this.next) { this.port.postMessage(currentTime); this.next = currentTime + (this.step || 0.02); }
    const over = currentTime - this.may;
    if (over > 0) { const until = Date.now() + Math.min(250, 1 + over * over * 1e5); while (Date.now() < until); }
    return true;
  }
});`;

/** Strategy for browsers whose offline context cannot pause. */
async function paced(ctx: OfflineAudioContext, step: number, tick: RenderTick) {
  const url = URL.createObjectURL(new Blob([PACER], { type: 'text/javascript' }));
  try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
  // The page sees the context's clock late in such a render, but each request says what the time is
  let now = 0;
  Object.defineProperty(ctx, 'currentTime', { get: () => now });
  const pacer = new AudioWorkletNode(ctx, 'render-pacer');
  pacer.connect(ctx.destination);
  const allow = (may: number) => pacer.port.postMessage({ may, step });
  let on = tick(0);
  allow(on ? step * SLACK : Infinity);
  pacer.port.onmessage = (e: MessageEvent<number>) => {
    if (!on || e.data === 0) return; // the tick at 0 is made
    now = e.data;
    on = tick(now);
    allow(on ? now + step * SLACK : Infinity);
  };
  const buf = await ctx.startRendering();
  pacer.port.close();
  pacer.disconnect();
  return buf;
}
