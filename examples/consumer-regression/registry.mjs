// Replace with your project's real registry (import it from the same module your app uses, so the test cannot drift).
// It must not read import.meta.env or any build-time variable.
export const makeOptions = () => ({
  allowedHosts: ['your-app.biotoxin.dev'],
  consentVersion: '1',
  pages: {
    home: {path: '/', title: 'Home'},
    listing: {path: '/items', title: 'Items'},
    detail: {path: '/items/detail', title: 'Item details'},
    privacy: {path: '/privacy', title: 'Privacy notice'},
  },
  events: {data_export: {format: {type: 'enum', values: ['csv', 'json']}}},
});
