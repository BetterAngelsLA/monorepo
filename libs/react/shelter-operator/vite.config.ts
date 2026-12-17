import { mergeConfig } from 'vitest/config';
import {
  baseVitestConfig,
  svgTestResolver,
} from '../../../libs/vite-utils/src/index';

export default mergeConfig(baseVitestConfig, {
  plugins: process.env.VITEST ? [svgTestResolver()] : [],
  resolve: { tsconfigPaths: true },
  test: { environment: 'jsdom' },
});
