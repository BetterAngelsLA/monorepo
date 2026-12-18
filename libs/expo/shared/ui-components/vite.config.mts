/// <reference types='vitest' />
import { reactNative } from 'vitest-native';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    reactNative({
      transform: [
        'react-native-select-dropdown',
        'sanitize-html',
        'htmlparser2',
      ],
      hotRuntime: false,
    }),
  ],
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
});
