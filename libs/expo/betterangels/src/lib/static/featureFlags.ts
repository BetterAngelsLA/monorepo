export const FeatureFlags = {
  CLIENT_DEDUPE_FF: 'ffClientDedupe',
  REFERRALS: 'ffReferrals',
  // The values are external feature-flag keys (remote config), not code — they
  // keep the historical "Prod" spelling so existing configuration stays valid.
  HMIS_DIRECT_DEMO: 'ffHmisProdDemo',
  HMIS_DIRECT_DEMO_DEBUG_MODE: 'ffHmisProdDemoDebugMode',
} as const;
