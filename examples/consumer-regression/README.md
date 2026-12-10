# Consumer privacy regression (offline)

Copy `registry.mjs` and `privacy.test.mjs` into a consuming project, point `registry.mjs` at the project's real page and
event registry (the same module the app imports; keep it free of `import.meta.env`), and run:

```sh
node --test examples/consumer-regression/privacy.test.mjs
```

`@biotoxin/analytics/testing` simulates a browser in Node, forces a **synthetic** measurement ID and records the script
tags and gtag commands the SDK would issue. It never opens a connection. A passing run proves, for your registry and your
allowed hosts: nothing loads or is queued before consent; a decline persists; one grant gives one tag and one safe page view
(no query, hash, title, referrer path); nothing queued before consent is replayed; unknown events/parameters are rejected;
withdrawal (including cross-tab and during script load) stops everything and clears only the package's own cookies; stale,
corrupt or other-version consent fails closed; other hosts, plain http, unregistered routes and pre-existing Google tags never
collect; `diagnose()` is inert.

It does **not** replace the manual browser checks in `docs/INTEGRATION.md`: Google's own SDK may add parameters the kit cannot
see, and GA4 property settings (Enhanced Measurement off, redaction, retention) live in the GA4 account.

## Checklist for a new frontend

- [ ] Registry module has no environment reads; `runPrivacyRegression` passes in CI-free local checks.
- [ ] Every dynamic route is a template (`/items/:id`) resolved with `createRouteResolver`; sensitive areas are separate tag-free documents.
- [ ] `analytics.diagnose()` reports no `error` issues in a production build served from the real hostname.
- [ ] Consent UI: both choices equally prominent, settings control in the footer, real privacy link, no preselected choice.
- [ ] Package pinned to an immutable tag; lockfile committed.
