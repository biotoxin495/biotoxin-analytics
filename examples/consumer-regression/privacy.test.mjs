// Run with: node --test examples/consumer-regression/privacy.test.mjs
// Needs no Google account, network or measurement ID: the kit substitutes a synthetic ID and a fake browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import {runPrivacyRegression} from '@biotoxin/analytics/testing';
import {makeOptions} from './registry.mjs';

for (const result of runPrivacyRegression(makeOptions, {pageKey: 'home'})) {
  test(result.name, () => assert.equal(result.passed, true, result.detail));
}
