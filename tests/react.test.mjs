import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';

// jsdom must exist before React DOM is imported. Real client, real React, no network: jsdom never loads scripts.
const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>', {url: 'https://app.example.com/', pretendToBeVisual: true});
for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'Node', 'Event', 'KeyboardEvent', 'MouseEvent', 'getComputedStyle', 'localStorage'])
  Object.defineProperty(globalThis, name, {value: dom.window[name], configurable: true, writable: true});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const React = await import('react');
const {createRoot} = await import('react-dom/client');
const {createAnalytics} = await import('../dist/index.js');
const {AnalyticsProvider, AnalyticsSettingsButton, ConsentBanner} = await import('../react/index.js');
const h = React.createElement;
const act = React.act;

const options = () => ({measurementId: 'G-TESTKIT01', enabled: true, allowedHosts: ['app.example.com'], pages: {home: {path: '/', title: 'Home'}}});
let root, client;
async function mount(variant, {saved} = {}) {
  dom.window.localStorage.clear();
  if (saved) dom.window.localStorage.setItem('biotoxin.analytics.G-TESTKIT01.consent', JSON.stringify({version: '1', choice: saved, expires: Date.now() + 1e6}));
  delete dom.window[Symbol.for('@biotoxin/analytics.owner')];
  dom.window.document.querySelectorAll('script').forEach(s => s.remove());
  delete dom.window.gtag; delete dom.window.dataLayer;
  client = createAnalytics(options());
  root = createRoot(dom.window.document.getElementById('root'));
  await act(async () => root.render(h(AnalyticsProvider, {client, page: 'home'}, h('footer', null, h(AnalyticsSettingsButton)), h(ConsentBanner, {variant}))));
}
test.afterEach(async () => { await act(async () => root?.unmount()); client?.stop(); root = undefined; });
const $ = sel => dom.window.document.querySelector(sel);
const buttons = () => [...dom.window.document.querySelectorAll('.bt-analytics-actions button')];
const key = (target, k) => act(async () => { target.dispatchEvent(new dom.window.KeyboardEvent('keydown', {key: k, bubbles: true})); });

for (const variant of ['banner', 'panel']) {
  test(`${variant}: first visit shows an equal-prominence choice, preselects nothing and does not steal focus`, async () => {
    await mount(variant);
    const [decline, allow] = buttons();
    assert.deepEqual(buttons().map(b => b.textContent), ['Decline', 'Allow analytics']);
    assert.equal(decline.className, allow.className);
    assert.equal(decline.type, 'button'); assert.equal(allow.type, 'button');
    assert.deepEqual([decline.tabIndex, allow.tabIndex], [0, 0], 'both are in the natural tab order');
    for (const b of [decline, allow]) assert.equal(b.getAttribute('aria-pressed'), null, 'no preselected state');
    assert.equal(dom.window.document.activeElement, dom.window.document.body);
    assert.equal($('aside').getAttribute('aria-label'), 'Optional analytics');
    assert.equal($('.bt-analytics-copy a').getAttribute('href'), '/privacy');
    assert.equal($('aside').dataset.variant, variant);
    assert.equal(client.getSnapshot().consent, 'unknown');
  });
}
test('no consent is recorded merely by rendering, focusing, or pressing Escape on the first-visit prompt', async () => {
  await mount('banner');
  await key($('aside'), 'Escape');
  assert.ok($('aside'), 'first-visit prompt must not be dismissible without a choice');
  assert.equal(client.getSnapshot().consent, 'unknown');
  assert.equal(dom.window.localStorage.length, 0);
});
test('panel settings: opens focused with current choice, Escape closes and restores focus to the opener', async () => {
  await mount('panel', {saved: 'granted'});
  assert.equal($('aside'), null, 'a stored choice hides the prompt');
  const opener = $('footer button');
  assert.equal(opener.getAttribute('aria-expanded'), 'false');
  opener.focus();
  await act(async () => opener.click());
  assert.equal(opener.getAttribute('aria-expanded'), 'true');
  assert.equal(dom.window.document.activeElement, $('.bt-analytics-copy strong'));
  assert.equal($('.bt-analytics-status').textContent, 'Analytics is currently allowed.');
  assert.equal($('.bt-analytics-status').getAttribute('role'), 'status');
  assert.equal(buttons().length, 3, 'decline, allow and close');
  await key($('aside'), 'Escape');
  assert.equal($('aside'), null);
  assert.equal(dom.window.document.activeElement, opener);
  assert.equal(client.getSnapshot().consent, 'granted', 'closing without a choice keeps the existing choice');
});
test('withdrawing from the settings panel applies immediately and states the new choice on reopen', async () => {
  await mount('panel', {saved: 'granted'});
  const opener = $('footer button');
  await act(async () => opener.click());
  await act(async () => buttons()[0].click());
  assert.equal(client.getSnapshot().consent, 'denied');
  assert.equal($('aside'), null);
  await act(async () => opener.click());
  assert.equal($('.bt-analytics-status').textContent, 'Analytics is currently declined.');
});
test('the default banner variant never renders the status line, even when settings are open', async () => {
  dom.window.localStorage.clear();
  await mount('banner', {saved: 'denied'});
  await act(async () => $('footer button').click());
  assert.equal($('.bt-analytics-status'), null);
});
