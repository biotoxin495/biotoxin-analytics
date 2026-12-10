// Compile-time contract. `npm run types` must pass; every @ts-expect-error must still be an error.
import {createAnalytics, createRouteResolver, defineEvents, definePages, type Analytics, type Options} from '../../dist/index.js';
import {AnalyticsProvider} from '../../react/index.js';

const pages = definePages({home: {path: '/', title: 'Home'}, detail: {path: '/items/detail', title: 'Item'}});
const events = defineEvents({
  module_open: {module: {type: 'enum', values: ['budget', 'tax']}, count: {type: 'number', min: 0, max: 10}, success: {type: 'boolean'}},
  export_complete: {},
});
const analytics = createAnalytics({measurementId: 'G-TESTKIT01', allowedHosts: ['a.example.com'], pages, events});

analytics.start('home');
analytics.page('detail');
analytics.track('module_open', {module: 'budget', count: 3, success: true});
analytics.track('export_complete');
analytics.track('module_open');
// @ts-expect-error unregistered page key
analytics.page('nope');
// @ts-expect-error unregistered event
analytics.track('nope');
// @ts-expect-error enum value not in the schema
analytics.track('module_open', {module: 'private@example.com'});
// @ts-expect-error wrong value type
analytics.track('module_open', {count: '3'});
// @ts-expect-error unknown parameter
analytics.track('module_open', {email: 'x'});

// Inline literals are inferred without helpers too.
const inline = createAnalytics({allowedHosts: [], pages: {home: {path: '/', title: 'Home'}}, events: {done: {ok: {type: 'boolean'}}}});
inline.track('done', {ok: false});
// @ts-expect-error inline registry is narrowed as well
inline.page('other');

// Backward compatibility: widely-typed options and the unparameterised Analytics type stay string-keyed.
const loose: Options = {allowedHosts: [], pages: {x: {path: '/', title: 'X'}}};
const wide: Analytics = createAnalytics(loose);
wide.start('anything');
wide.track('anything', {whatever: 1});
// A narrowly typed client is accepted wherever the legacy `Analytics` type was.
const legacy: Analytics = analytics;
void legacy;

// Diagnostics are read-only and typed.
const report = analytics.diagnose('home');
const ok: boolean = report.ok;
const eligible: boolean | null = report.eligible;
void ok; void eligible;

// Route resolver returns registered keys or the deliberately unregistered sentinel.
const resolve = createRouteResolver({'/': 'home', '/items/:id': 'detail'});
const key: 'home' | 'detail' | 'unregistered' = resolve('/items/42');
void key;

// React provider enforces the same page keys.
AnalyticsProvider({client: analytics, page: 'home'});
// @ts-expect-error unregistered page key for the provider
AnalyticsProvider({client: analytics, page: 'nope'});
// The documented sentinel is accepted by the provider (it makes the client fail closed); other strings are not.
AnalyticsProvider({client: analytics, page: resolve('/secret/area')});
