/// <reference types='vitest' />
import tailwindcss from '@tailwindcss/postcss';
import react from '@vitejs/plugin-react';
import path from 'path';
import { nxReadySignal } from '@nx/vite/plugins/nx-ready-signal.plugin';
import { defineConfig } from 'vite';
import {
  monorepoTsconfigAliases,
  svgTestResolver,
} from '../../libs/vite-utils/src/index';
import {
  baseHrefPlugin,
  getBuildBasePath,
} from '../../tools/shared/get-base-path.mjs';

const SERVER_PORT = 8200;
const SERVER_PORT_PREVIEW = 8201;
const WORKSPACE_ROOT = path.resolve(import.meta.dirname, '../..');

export default defineConfig(({ mode }) => {
  const basePath = getBuildBasePath();
  return {
    base: basePath,
    root: import.meta.dirname,
    cacheDir: '../../node_modules/.vite/apps/wildfires',

    define: {
      'import.meta.env.VITE_APP_BASE_PATH': JSON.stringify(basePath),
    },

    server: {
      port: SERVER_PORT,
      host: 'localhost',
      fs: { allow: [WORKSPACE_ROOT] },
    },

    preview: {
      port: SERVER_PORT_PREVIEW,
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

    resolve: {
      alias: monorepoTsconfigAliases(
        path.resolve(import.meta.dirname, '../..'),
      ),
    },

    css: {
      postcss: {
        plugins: [
          tailwindcss({
            base: path.resolve(import.meta.dirname, '../..'),
            optimize: mode === 'development' ? { minify: false } : undefined,
          }),
        ],
      },
    },

    // Uncomment this if you are using workers.
    // worker: {
    //  plugins: [],
    // },

    build: {
      outDir: '../../dist/apps/wildfires',
      emptyOutDir: true,
      reportCompressedSize: true,
      commonjsOptions: {
        transformMixedEsModules: true,
      },
    },

    test: {
      globals: true,
      environment: 'jsdom',
      include: ['src/**/*.{test,spec}.{ts,tsx}'],
    },
  };
});
