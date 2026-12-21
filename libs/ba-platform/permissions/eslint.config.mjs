import rootConfig from '../../../eslint.config.mjs';

export default [
  ...rootConfig,
  {
    files: ['src/**/*.{ts,tsx,js,jsx}'],
    rules: {
      'import-x/export': 'off', // barrel file re-exports trigger this
    },
  },
];
