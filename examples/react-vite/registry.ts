// Pure and environment-free: safe to import from Node tests (see examples/consumer-regression) and from the app.
import {defineEvents, definePages, createRouteResolver} from '@biotoxin/analytics';

export const pages = definePages({
  home: {path: '/', title: 'Home'},
  listing: {path: '/items', title: 'Items'},
  detail: {path: '/items/detail', title: 'Item details'},
  privacy: {path: '/privacy', title: 'Privacy notice'},
});
export const events = defineEvents({
  data_export: {format: {type: 'enum', values: ['csv', 'json']}},
});
/** Router pathname -> registered page key. Anything else resolves to 'unregistered', which stops tracking. */
export const pageKeyFor = createRouteResolver({'/': 'home', '/items': 'listing', '/items/:id': 'detail', '/privacy': 'privacy'});
export const allowedHosts = ['your-app.biotoxin.dev'];
