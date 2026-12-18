// Unit tests for the app's pure logic (patches, sub-patches, bypass, share links…). They run in
// Node, without the browser or the audio engine. The build's single-file plugin is left out here.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    css: false,
  },
});
