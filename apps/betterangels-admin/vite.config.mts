/// <reference types='vitest' />
import tailwindcss from '@tailwindcss/postcss';
import react from '@vitejs/plugin-react';
import path from 'path';
import { nxReadySignal } from '@nx/vite/plugins/nx-ready-signal.plugin';
import { ProxyOptions, defineConfig } from 'vite';
import {
  monorepoTsconfigAliases,
  svgTestResolver,
} from '../../libs/vite-utils/src/index';
import {
  baseHrefPlugin,
  getBuildBasePath,
} from '../../tools/shared/get-base-path.mjs';

const SERVER_PORT = 8084;
const WORKSPACE_ROOT = path.resolve(import.meta.dirname, '../..');

const MEDIA_PATH = path.resolve(
  import.meta.dirname,
  '../betterangels-backend/media',
);
const devServerProxy: Record<string, string | ProxyOptions> = {
  // to import media from from betterangels-backend
  '/media': {
    target: `http://localhost:${SERVER_PORT}/@fs${MEDIA_PATH}`,
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/media/, ''),
  },
};

export default defineConfig(({ mode }) => {
  const isDev = mode === 'development';
  const basePath = getBuildBasePath();
  return {
    base: basePath,
    root: import.meta.dirname,
    cacheDir: '../../node_modules/.vite/apps/betterangels-admin',

    define: {
      'import.meta.env.VITE_APP_BASE_PATH': JSON.stringify(basePath),
    },

    ...(isDev && {
      server: {
        port: SERVER_PORT,
        host: true,
        proxy: devServerProxy,
        fs: { allow: [WORKSPACE_ROOT] },
      },
    }),

    preview: {
      port: 8184,
      host: 'localhost',
    },

    plugins: [
      react(),
      baseHrefPlugin(basePath),
      nxReadySignal(),
      // Vite handles ?raw SVG imports natively.
      // Only stub SVGs during Vitest runs (avoids cross-package Denied ID).
      ...(process.env.VITEST ? [svgTestResolver()] : []),
    ],

    css: {
      postcss: {
        plugins: [
          tailwindcss({
            base: WORKSPACE_ROOT,
            optimize: isDev ? { minify: false } : undefined,
          }),
        ],
      },
    },

    resolve: { alias: monorepoTsconfigAliases(WORKSPACE_ROOT) },

    test: {
      globals: true,
      environment: 'jsdom',
      include: ['src/**/*.{test,spec}.{ts,tsx}'],
    },

    build: {
      outDir: '../../dist/apps/betterangels-admin',
      emptyOutDir: true,
      reportCompressedSize: true,
      commonjsOptions: {
        transformMixedEsModules: true,
      },
    },
  };
});
