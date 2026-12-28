// Runs around every test file (setupFiles in vitest.config.ts). Files that share what they load also share the global object, so what a file puts there,
// such as the stand-ins for Web Audio or a store, is taken away again after it, and what it left running is stopped.
import { afterAll, vi } from 'vitest';

const before = Object.getOwnPropertyDescriptors(globalThis) as Record<PropertyKey, PropertyDescriptor>;
const { setInterval: start } = globalThis, running: ReturnType<typeof setInterval>[] = [];
// The audio engine ticks for as long as there is a page
globalThis.setInterval = ((...x: Parameters<typeof start>) => { const id = start(...x); running.push(id); return id; }) as typeof start;

afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  running.forEach(id => clearInterval(id));
  for (const key of Reflect.ownKeys(globalThis)) if (!(key in before)) Reflect.deleteProperty(globalThis, key);
  for (const key of Reflect.ownKeys(before)) {
    const was = before[key], now = Object.getOwnPropertyDescriptor(globalThis, key);
    if (was.configurable && (!now || now.value !== was.value || now.get !== was.get)) Object.defineProperty(globalThis, key, was);
    else if (was.writable && now && now.value !== was.value) (globalThis as Record<PropertyKey, unknown>)[key] = was.value;
  }
});
