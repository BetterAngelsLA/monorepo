/**
 * Internal entry point for the hmisDirect feature's direct HMIS access.
 *
 * Not re-exported from the `lib/hmisDirect` barrel — feature-private by design;
 * delete alongside the feature.
 */
export * from './apiClient';
export * from './constants';
export * from './errors';
export * from './resolveBaseUrl';
export * from './types';
export * from './utils';
