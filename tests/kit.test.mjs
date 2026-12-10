import test from 'node:test';
import assert from 'node:assert/strict';
import {runPrivacyRegression} from '../dist/testing.js';

const registry = () => ({
  allowedHosts: ['app.example.com'], consentVersion: '3',
  pages: {home: {path: '/', title: 'Home'}, listing: {path: '/items', title: 'Items'}, detail: {path: '/items/detail', title: 'Item details'}},
  events: {data_export: {format: {type: 'enum', values: ['csv', 'json']}}, layer_toggle: {visible: {type: 'boolean'}}},
});
test('the privacy kit passes for a compliant registry and reports every scenario by name', () => {
  const results = runPrivacyRegression(registry);
  assert.ok(results.length >= 15, `only ${results.length} scenarios ran`);
  assert.deepEqual(results.filter(r => !r.passed), []);
  assert.equal(new Set(results.map(r => r.name)).size, results.length, 'scenario names must be unique');
});
test('the kit works without registered events and with an explicit start page and host', () => {
  const results = runPrivacyRegression(() => ({...registry(), events: undefined, allowedHosts: ['x.example.com', 'app.example.com']}), {hostname: 'app.example.com', pageKey: 'listing'});
  assert.deepEqual(results.filter(r => !r.passed), []);
});
test('the kit actually fails when a protection is broken (it is not vacuous)', () => {
  // A preview hostname in the allowlist is a real misconfiguration the host scenario must catch.
  const broken = runPrivacyRegression(() => ({...registry(), allowedHosts: ['app.example.com', 'preview.invalid']}));
  const failed = broken.filter(r => !r.passed).map(r => r.name);
  assert.deepEqual(failed, ['hostnames outside allowedHosts never load']);
});
test('the kit leaves no globals behind', () => {
  runPrivacyRegression(registry);
  assert.equal('window' in globalThis, false);
  assert.equal('document' in globalThis, false);
});
