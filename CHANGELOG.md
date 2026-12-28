# Changelog

## Unreleased

- Disable automatic page views before the Google tag loads so only the consented, allowlisted view is sent.

- Typed registries: `definePages`, `defineEvents`, generic `Options`/`Analytics` (defaults keep existing code compiling) and `createRouteResolver` for static route templates.
- Read-only diagnostics with stable codes (`analytics.diagnose()`, `diagnoseOptions()`); `createAnalytics` now shares the same validators and keeps its original error messages.
- Reference `variant="panel"` consent UI, Escape-to-close with focus restore, `aria-expanded` on the settings button, reduced-motion and forced-colors CSS.
- `@biotoxin/analytics/testing`: offline fake browser and `runPrivacyRegression` scenarios; consumer example and checklist; Cloudflare Pages build-time guidance.
- Local `dist:check` / `pack:check` / type tests; jsdom and optional real-Chromium (Playwright) suites. No runtime dependencies added.

## 0.1.0

- Initial GA4 web tracking core with consent-first script loading, static routes, explicit event schemas and host gating.
- Per-project consent state, cross-tab synchronization, withdrawal, expiry and settings UI.
- Optional React adapter and minimal responsive CSS, integration examples and rollout checklist.
- TypeScript declarations and automated core regression tests.
