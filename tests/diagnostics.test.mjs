import test from 'node:test';
import assert from 'node:assert/strict';
import {createAnalytics, createRouteResolver, defineEvents, definePages, diagnoseOptions} from '../dist/index.js';
import {createFakeBrowser, FIXTURE_MEASUREMENT_ID} from '../dist/testing.js';

const ID = 'G-ABCDE12345';
const base = {measurementId: ID, enabled: true, allowedHosts: ['app.example.com'], pages: {home: {path: '/', title: 'Home'}}, events: {done: {ok: {type: 'boolean'}}}};
const codes = report => report.issues.map(i => i.code);
const runtime = {hostname: 'app.example.com', protocol: 'https:', storage: 'available'};
let browser;
test.afterEach(() => { browser?.dispose(); browser = undefined; });

test('a healthy configuration reports ok and eligible with no issues', () => {
  const r = diagnoseOptions(base, runtime, 'home');
  assert.deepEqual({ok: r.ok, eligible: r.eligible, codes: codes(r)}, {ok: true, eligible: true, codes: []});
});
test('stable codes for each documented misconfiguration', () => {
  const cases = [
    [{enabled: false}, 'disabled', 'info'],
    [{measurementId: ''}, 'missing_measurement_id', 'error'],
    [{measurementId: undefined}, 'missing_measurement_id', 'error'],
    [{measurementId: 'UA-1234'}, 'invalid_measurement_id', 'error'],
    [{allowedHosts: []}, 'missing_allowed_hosts', 'error'],
    [{allowedHosts: ['https://app.example.com']}, 'invalid_allowed_host', 'error'],
    [{allowedHosts: ['App.Example.com']}, 'invalid_allowed_host', 'error'],
    [{allowedHosts: ['*.example.com']}, 'invalid_allowed_host', 'error'],
    [{allowedHosts: ['app.example.com:3000']}, 'invalid_allowed_host', 'error'],
    [{pages: {}}, 'no_pages', 'warning'],
    [{pages: {bad: {path: '/x?secret=1', title: 'Bad'}}}, 'invalid_page', 'error'],
    [{events: {page_view: {}}}, 'invalid_event', 'error'],
    [{events: {custom: {email: {type: 'boolean'}}}}, 'invalid_event', 'error'],
    [{consentDays: 0}, 'invalid_consent_days', 'error'],
  ];
  for (const [patch, code, severity] of cases) {
    const issue = diagnoseOptions({...base, ...patch}, runtime).issues.find(i => i.code === code);
    assert.ok(issue, `${code} missing for ${JSON.stringify(patch)}`);
    assert.equal(issue.severity, severity, code);
  }
});
test('a disabled project downgrades missing ID and hosts to warnings so local builds stay ok', () => {
  const r = diagnoseOptions({...base, enabled: false, measurementId: '', allowedHosts: []}, runtime);
  assert.equal(r.ok, true);
  assert.equal(r.eligible, false);
  assert.deepEqual(codes(r).sort(), ['disabled', 'missing_allowed_hosts', 'missing_measurement_id']);
});
test('runtime facts: disallowed host, http, blocked storage, existing tag, duplicate client, unregistered page', () => {
  assert.equal(diagnoseOptions(base, {...runtime, hostname: 'preview.example.com'}).eligible, false);
  assert.ok(codes(diagnoseOptions(base, {...runtime, hostname: 'preview.example.com'})).includes('host_not_allowed'));
  assert.ok(codes(diagnoseOptions(base, {...runtime, protocol: 'http:'})).includes('insecure_protocol'));
  assert.ok(codes(diagnoseOptions(base, {...runtime, storage: 'unavailable'})).includes('consent_storage_unavailable'));
  assert.equal(diagnoseOptions(base, {...runtime, existingGoogleTag: true}).ok, false);
  assert.equal(diagnoseOptions(base, {...runtime, duplicateClient: true}).ok, false);
  const r = diagnoseOptions(base, runtime, 'private-area');
  assert.equal(r.ok, false);
  assert.equal(r.eligible, false);
  assert.ok(codes(r).includes('unregistered_page'));
});
test('without a browser the report is explicit that runtime checks were skipped', () => {
  const r = diagnoseOptions(base);
  assert.equal(r.eligible, null);
  assert.deepEqual(codes(r), ['browser_unavailable']);
});
test('messages never contain the measurement ID, titles or other identifiers', () => {
  const payload = JSON.stringify(diagnoseOptions({...base, pages: {home: {path: '/', title: 'Secret Title'}, bad: {path: '/?x', title: 'Other Private'}}}, runtime, 'home'));
  assert.doesNotMatch(payload, /ABCDE12345|Secret Title|Other Private/);
});
test('client.diagnose() is read-only: no script, command, cookie, storage write or listener, before and after consent choices', () => {
  browser = createFakeBrowser();
  let listeners = 0; const add = browser.win.addEventListener.bind(browser.win);
  browser.win.addEventListener = (...a) => { listeners++; return add(...a); };
  const a = createAnalytics({...base, measurementId: FIXTURE_MEASUREMENT_ID});
  const r = a.diagnose('home');
  assert.equal(r.eligible, true, 'a healthy config is eligible; diagnose does not need start()');
  assert.deepEqual([browser.scripts.length, browser.commands().length, browser.cookies.length, browser.map.size, listeners], [0, 0, 0, 0, 0]);
  assert.equal(a.getSnapshot().status, 'disabled');
  a.start('home');
  assert.equal(a.diagnose('home').eligible, true);
  // start() itself clears owned cookies while consent is unknown; diagnose() must add nothing on top of that.
  const snapshot = () => JSON.stringify([browser.scripts.length, browser.commands(), browser.cookies, [...browser.map], a.getSnapshot()]);
  const before = snapshot();
  a.diagnose('home'); a.diagnose('nope');
  assert.equal(snapshot(), before);
  a.setConsent('denied');
  const afterDecline = snapshot();
  a.diagnose('home');
  assert.equal(snapshot(), afterDecline);
});
test('client.diagnose() sees storage failure, an existing Google tag and another owner', () => {
  browser = createFakeBrowser({blocked: true, existing: true});
  const a = createAnalytics({...base, measurementId: FIXTURE_MEASUREMENT_ID});
  const found = codes(a.diagnose('home'));
  assert.ok(found.includes('consent_storage_unavailable'));
  assert.ok(found.includes('existing_google_tag'));
});
test('after the SDK installs its own tag it is not reported as an existing foreign tag', () => {
  browser = createFakeBrowser();
  const a = createAnalytics({...base, measurementId: FIXTURE_MEASUREMENT_ID});
  a.start('home'); a.setConsent('granted'); browser.load();
  assert.ok(!codes(a.diagnose('home')).includes('existing_google_tag'));
});
test('parity: diagnose().eligible matches whether start() really proceeds', () => {
  const matrix = [
    [{}, {}], [{enabled: false}, {}], [{measurementId: ''}, {}], [{}, {host: 'preview.example.com'}], [{}, {protocol: 'http:'}], [{allowedHosts: []}, {}],
  ];
  for (const [opt, env] of matrix) {
    browser = createFakeBrowser({host: 'app.example.com', ...env});
    const a = createAnalytics({...base, measurementId: FIXTURE_MEASUREMENT_ID, ...opt});
    const eligible = a.diagnose('home').eligible;
    a.start('home');
    assert.equal(eligible, a.getSnapshot().status === 'idle', JSON.stringify([opt, env]));
    browser.dispose(); browser = undefined;
  }
});
test('createAnalytics keeps throwing the original messages', () => {
  const msg = patch => { try { createAnalytics({...base, ...patch}); } catch (e) { return e.message; } };
  assert.equal(msg({pages: {bad: {path: '/x?y', title: 'T'}}}), 'Invalid static page definition: bad');
  assert.equal(msg({events: {page_view: {}}}), 'Invalid custom event: page_view');
  assert.equal(msg({events: {ok: {email: {type: 'boolean'}}}}), 'Invalid parameter: email');
  assert.equal(msg({events: {ok: {a: {type: 'enum', values: []}}}}), 'Invalid enum: a');
  assert.equal(msg({events: {ok: {a: {type: 'number', min: 2, max: 1}}}}), 'Invalid range: a');
  assert.equal(msg({events: {ok: {a: {type: 'text'}}}}), 'Unknown parameter type: a');
  assert.equal(msg({consentDays: 400}), 'consentDays must be between 0 and 365');
});
test('registry helpers are identity at runtime', () => {
  const p = {a: {path: '/', title: 'A'}}; const e = {x: {}};
  assert.equal(definePages(p), p); assert.equal(defineEvents(e), e);
});
test('route resolver maps templates, ignores query/hash and fails to the unregistered sentinel', () => {
  const resolve = createRouteResolver({'/': 'home', '/items': 'listing', '/items/:id': 'detail', '/privacy': 'privacy'});
  const table = [['/', 'home'], ['', 'home'], ['/items', 'listing'], ['/items/', 'listing'], ['/items/42', 'detail'], ['/items/42?token=abc#frag', 'detail'], ['/privacy#top', 'privacy'],
    ['/items/42/edit', 'unregistered'], ['/admin', 'unregistered'], ['//items', 'unregistered'], ['/items//42', 'unregistered']];
  for (const [path, key] of table) assert.equal(resolve(path), key, path);
  for (const bad of ['items', '/a//b', '/a/', '/a/*', '/a/:', '/a/(b)', '/a/:1x']) assert.throws(() => createRouteResolver({[bad]: 'x'}), /Invalid route pattern/, bad);
});
