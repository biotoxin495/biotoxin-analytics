// Real Chromium, fully offline: every request is intercepted, the SDK is served from dist/ and Google's tag
// is replaced by a stub that only records that it was requested. Skipped when Playwright is unavailable
// (run `npm run test:browser` where Chromium is installed).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

let chromium;
try { ({chromium} = createRequire(import.meta.url)('playwright')); } catch { /* optional tooling */ }
const SKIP = chromium ? false : 'playwright is not installed';
const ORIGIN = 'https://app.example.test';
const dist = name => readFileSync(fileURLToPath(new URL(`../../dist/${name}`, import.meta.url)), 'utf8');
const HTML = `<!doctype html><title>Sensitive Title</title><body><h1>app</h1><script type="module">
import {createAnalytics} from '/dist/index.js';
window.analytics = createAnalytics({measurementId:'G-TESTKIT01', enabled:true, allowedHosts:['app.example.test'],
  pages:{home:{path:'/',title:'Home'}, detail:{path:'/items/detail',title:'Item'}}, events:{done:{ok:{type:'boolean'}}}});
window.analytics.start('home'); window.ready = true;
</script>`;

async function open(browser, {storage} = {}) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const google = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === ORIGIN) {
      if (url.pathname.startsWith('/dist/')) return route.fulfill({contentType: 'text/javascript', body: dist(url.pathname.slice(6))});
      return route.fulfill({contentType: 'text/html', body: HTML});
    }
    google.push(url.href);
    if (url.hostname === 'www.googletagmanager.com') return route.fulfill({contentType: 'text/javascript', body: '/* stub gtag.js */'});
    return route.abort();
  });
  if (storage) await context.addInitScript(([k, v]) => localStorage.setItem(k, v), storage);
  return {context, page, google};
}
const goto = async (page, path = '/') => { await page.goto(`${ORIGIN}${path}`); await page.waitForFunction('window.ready === true'); };
const commands = page => page.evaluate(() => (window.dataLayer ?? []).map(a => Array.from(a)));
const KEY = 'biotoxin.analytics.G-TESTKIT01.consent';

test('before any choice nothing is requested, navigation included; a decline survives reloads', {skip: SKIP}, async () => {
  const browser = await chromium.launch();
  try {
    const {context, page, google} = await open(browser);
    await goto(page);
    await page.evaluate(() => { analytics.page('detail'); analytics.track('done', {ok: true}); });
    await page.waitForTimeout(100);
    assert.deepEqual(google, []);
    assert.deepEqual(await commands(page), []);
    await page.evaluate(() => analytics.setConsent('denied'));
    await goto(page, '/items/1?utm=secret#/x'); await goto(page);
    assert.deepEqual(google, [], 'no Google request after a decline and reloads');
    assert.equal(await page.evaluate(() => document.querySelectorAll('script[src*="googletagmanager"]').length), 0);
    assert.deepEqual((await context.cookies()).map(c => c.name), []);
    await context.close();
  } finally { await browser.close(); }
});

test('grant loads exactly one tag and one page view that carries no query, hash or title', {skip: SKIP}, async () => {
  const browser = await chromium.launch();
  try {
    const {context, page, google} = await open(browser);
    await goto(page, '/?token=secrettoken#/private-route');
    await page.evaluate(() => { analytics.setConsent('granted'); analytics.setConsent('granted'); });
    await page.waitForFunction(() => analytics.getSnapshot().status === 'ready');
    const tags = google.filter(u => u.includes('/gtag/js'));
    assert.equal(tags.length, 1);
    assert.equal(google.length, 1, 'only the tag itself was requested');
    const log = await commands(page);
    const views = log.filter(c => c[0] === 'event' && c[1] === 'page_view');
    assert.equal(views.length, 1);
    assert.equal(views[0][2].page_location, `${ORIGIN}/`);
    assert.doesNotMatch(JSON.stringify(log), /secrettoken|private-route|Sensitive Title/);
    await context.close();
  } finally { await browser.close(); }
});

test('withdrawal disables collection at once, and a reload after withdrawal loads nothing', {skip: SKIP}, async () => {
  const browser = await chromium.launch();
  try {
    const {context, page, google} = await open(browser);
    await goto(page);
    await page.evaluate(() => analytics.setConsent('granted'));
    await page.waitForFunction(() => analytics.getSnapshot().status === 'ready');
    await page.evaluate(() => analytics.setConsent('denied'));
    assert.equal(await page.evaluate(() => window['ga-disable-G-TESTKIT01']), true);
    assert.equal(await page.evaluate(() => analytics.page('detail') || analytics.track('done', {ok: true})), false);
    const stored = await page.evaluate(k => JSON.parse(localStorage.getItem(k)).choice, KEY);
    assert.equal(stored, 'denied');
    const before = google.length;
    await goto(page);
    assert.equal(google.length, before, 'no new Google request after reload');
    await context.close();
  } finally { await browser.close(); }
});

test('withdrawal in another tab stops this tab (cross-tab storage event)', {skip: SKIP}, async () => {
  const browser = await chromium.launch();
  try {
    const {context, page} = await open(browser);
    await goto(page);
    await page.evaluate(() => analytics.setConsent('granted'));
    await page.waitForFunction(() => analytics.getSnapshot().status === 'ready');
    const other = await context.newPage();
    await other.goto(`${ORIGIN}/`);
    await other.evaluate(k => localStorage.setItem(k, JSON.stringify({version: '1', choice: 'denied', expires: Date.now() + 1e6})), KEY);
    await page.waitForFunction(() => analytics.getSnapshot().consent === 'denied');
    assert.equal(await page.evaluate(() => window['ga-disable-G-TESTKIT01']), true);
    await context.close();
  } finally { await browser.close(); }
});
