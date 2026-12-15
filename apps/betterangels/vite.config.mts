/// <reference types='vitest' />
import { reactNative } from 'vitest-native';
import { defineConfig } from 'vitest/config';
import { nxReadySignal } from '@nx/vite/plugins/nx-ready-signal.plugin';

export default defineConfig({
  plugins: [
    reactNative({
      transform: ['sanitize-html', 'htmlparser2'],
      hotRuntime: false,
    }),
    nxReadySignal(),
  ],
  test: {
    globals: true,
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    passWithNoTests: true,
  },
});
