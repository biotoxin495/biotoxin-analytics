# Local Development Centre

Node 20+; root package has no committed npm lockfile, so npm install --no-package-lock is used with the existing pinned TypeScript dependency. Builds the actual SDK and exposes a tiny local disabled-mode API demonstration, with CSP preventing any network tracking; no GA4 ID or production credentials. Existing npm run check covers build and tests (including consent fixtures). React example is copy-in documentation, not a standalone Vite project; real consumer/GA4 integration is outside this preview.
