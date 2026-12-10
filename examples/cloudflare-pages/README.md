# Cloudflare Pages build-time configuration

This package never needs a server-side secret. Everything it consumes is **public and baked in at build time**:

| Setting | Where | Public? |
|---|---|---|
| `VITE_GA_MEASUREMENT_ID` (`G-XXXXXXXX`) | Pages project → Settings → Variables and secrets, set for **Production** (build) | Yes. It ships in the JS bundle. |
| `allowedHosts` | In code (`registry.ts`) | Yes |

- Leave the variable **unset** for Preview deployments and local builds: with no ID the SDK stays off (`diagnose()` reports `missing_measurement_id` as a warning when `enabled` is false). Preview hosts are also rejected by `allowedHosts`.
- Changing a `VITE_*` variable requires a new build; it is not read at runtime.
- Never store a GA Data API service account, OAuth token or Measurement Protocol secret in a `VITE_*` variable or in Pages build variables for a public site. Reporting credentials belong only in a server-side service.
- Serve public pages and any private/sensitive workflow as **separate documents** (separate Pages projects or distinct HTML entry points). Only the public project imports `@biotoxin/analytics`.
- This repository does not configure Cloudflare, GA4 properties or any account. Those remain operator actions listed in `docs/INTEGRATION.md`.
