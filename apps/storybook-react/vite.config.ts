import { defineConfig } from 'vite';
import { nxReadySignal } from '@nx/vite/plugins/nx-ready-signal.plugin';

// export default defineConfig(() => ({
export default defineConfig(({ mode }) => {
  return {
    root: __dirname,
    cacheDir: '../../node_modules/.vite/apps/storybook-react',

    plugins: [nxReadySignal()],
    // Uncomment this if you are using workers.
    // worker: {
    //  plugins: [],
    // },
    resolve: { tsconfigPaths: true },
    test: {
      watch: false,
      globals: true,
      environment: 'jsdom',
      include: ['src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
      passWithNoTests: true,
      reporters: ['default'],
      coverage: {
        include: ['src/**/*.{ts,tsx}'],
        reportsDirectory: '../../coverage/apps/storybook-react',
        provider: 'v8' as const,
      },
    },
  };
});
