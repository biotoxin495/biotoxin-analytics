import {createAnalytics} from '@biotoxin/analytics';
import {allowedHosts, events, pages} from './registry';

// VITE_GA_MEASUREMENT_ID is a public build-time value (it ends up in the bundle); never put a service account,
// OAuth token or Measurement Protocol secret in any VITE_* variable. See docs/INTEGRATION.md#cloudflare-pages.
export const analytics = createAnalytics({
  measurementId: import.meta.env.VITE_GA_MEASUREMENT_ID,
  enabled: import.meta.env.PROD,
  allowedHosts,
  pages,
  events,
});

// Typed: analytics.track('data_export', {format: 'csv'}) compiles; analytics.track('data_export', {format: 'pdf'}) does not.
if (import.meta.env.DEV) console.info('[analytics]', analytics.diagnose().issues.map(i => `${i.code}: ${i.message}`));
