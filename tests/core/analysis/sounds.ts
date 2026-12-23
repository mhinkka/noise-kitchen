// Sounds whose frequencies are known, for the tests of what measures sound.

/** Samples in a second, where a test does not say otherwise. */
export const RATE = 48000;
/** secs seconds of a function of the time. */
export const sound = (secs: number, f: (t: number, i: number) => number, rate = RATE) => Float32Array.from({ length: Math.round(secs * rate) }, (_, i) => f(i / rate, i));
/** A sine, and a saw of up to 39 partials. */
export const sine = (hz: number, amp = 0.5) => (t: number) => amp * Math.sin(2 * Math.PI * hz * t);
export const saw = (hz: number, amp = 0.5) => (t: number) => { let v = 0; for (let n = 1; n * hz < 16000 && n < 40; n++) v += Math.sin(2 * Math.PI * hz * n * t) / n; return v * amp; };
/** Noise that is the same at every run. */
export const noise = () => { let s = 1; return () => { s = (s * 16807) % 2147483647; return s / 1073741823.5 - 1; }; };
