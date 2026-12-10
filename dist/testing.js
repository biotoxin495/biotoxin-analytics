import { createAnalytics } from './index.js';
export const FIXTURE_MEASUREMENT_ID = 'G-TESTKIT01';
export const FIXTURE_SECRETS = Object.freeze({ query: 'secrettoken', title: 'Sensitive Title', referrerQuery: 'private@example.com' });
/* eslint-disable @typescript-eslint/no-explicit-any */
export function createFakeBrowser(options = {}) {
    const { host = 'app.example.com', protocol = 'https:', storage = {}, blocked = false, existing = false } = options;
    const win = new EventTarget();
    const doc = new EventTarget();
    const map = new Map(Object.entries(storage));
    const scripts = [];
    const cookies = [];
    const timers = new Map();
    let timer = 0;
    win.location = { hostname: host, protocol, origin: `${protocol}//${host}`, href: `${protocol}//${host}/private?token=${FIXTURE_SECRETS.query}#/secret-route` };
    win.localStorage = {
        getItem(k) { if (blocked)
            throw new Error('blocked'); return map.get(k) ?? null; },
        setItem(k, v) { if (blocked)
            throw new Error('blocked'); map.set(k, v); },
    };
    win.setTimeout = (fn, ms) => { timers.set(++timer, { fn, ms }); return timer; };
    win.clearTimeout = (id) => timers.delete(id);
    doc.referrer = `https://other.example.com/path?email=${FIXTURE_SECRETS.referrerQuery}`;
    doc.title = FIXTURE_SECRETS.title;
    const cookieValue = options.cookies ?? '_ga=legacy; bt_gtestkit01_ga=owned; bt_gtestkit01_ga_TESTKIT=owned2; bt_other_ga=other';
    Object.defineProperty(doc, 'cookie', { get: () => cookieValue, set: (value) => { cookies.push(value); } });
    doc.createElement = () => ({});
    doc.querySelector = () => (existing ? {} : null);
    doc.head = { appendChild: (s) => scripts.push(s) };
    const g = globalThis;
    g.window = win;
    g.document = doc;
    const commands = () => (win.dataLayer ?? []).map((a) => Array.from(a));
    const events = () => commands().filter(a => a[0] === 'event');
    return {
        win, doc, map, scripts, cookies, timers, commands, events,
        storeEvent(value, key = `biotoxin.analytics.${FIXTURE_MEASUREMENT_ID}.consent`) {
            const e = new Event('storage');
            Object.defineProperties(e, { key: { value: key }, newValue: { value } });
            win.dispatchEvent(e);
        },
        load: () => scripts[0].onload(),
        fail: () => scripts[0].onerror(),
        dispose() { delete g.window; delete g.document; },
    };
}
const consentRecord = (choice, version, expires = Date.now() + 100_000) => JSON.stringify({ choice, version, expires });
/**
 * Runs the portfolio's privacy scenarios against a project's own page/event registry.
 * `makeOptions` must return a fresh copy of the project's real options (pages, events, allowedHosts, consentVersion).
 * measurementId and enabled are overridden with a synthetic ID: never pass or use a production property here.
 */
export function runPrivacyRegression(makeOptions, regression = {}) {
    const probe = makeOptions();
    const pageKeys = Object.keys(probe.pages);
    const start = regression.pageKey ?? pageKeys[0];
    const host = regression.hostname ?? probe.allowedHosts[0];
    const version = probe.consentVersion ?? '1';
    const key = `biotoxin.analytics.${FIXTURE_MEASUREMENT_ID}.consent`;
    const off = `ga-disable-${FIXTURE_MEASUREMENT_ID}`;
    const eventNames = Object.keys(probe.events ?? {});
    const results = [];
    const check = (condition, message) => { if (!condition)
        throw new Error(message); };
    const scenario = (name, browser, body) => {
        const b = createFakeBrowser({ host, ...browser });
        try {
            body(b, () => createAnalytics({ ...makeOptions(), measurementId: FIXTURE_MEASUREMENT_ID, enabled: true }));
            results.push({ name, passed: true });
        }
        catch (error) {
            results.push({ name, passed: false, detail: error instanceof Error ? error.message : String(error) });
        }
        finally {
            b.dispose();
        }
    };
    // A genuinely new document (fresh window and owner slot) for next-visit checks. The previous browser is disposed first.
    const revisit = (storage, body) => {
        const g = globalThis;
        const previous = { window: g.window, document: g.document };
        const b2 = createFakeBrowser({ host, storage });
        try {
            body(b2, () => createAnalytics({ ...makeOptions(), measurementId: FIXTURE_MEASUREMENT_ID, enabled: true }));
        }
        finally {
            b2.dispose();
            g.window = previous.window;
            g.document = previous.document;
        }
    };
    const noLeaks = (b) => {
        const payload = JSON.stringify(b.commands());
        for (const secret of Object.values(FIXTURE_SECRETS))
            check(!payload.includes(secret), `a private fixture value reached the tag payload: ${secret}`);
        check(!/secret-route/.test(payload), 'the raw location hash reached the tag payload');
    };
    scenario('fresh visit and navigation before consent produce no script and no commands', {}, (b, make) => {
        const a = make();
        a.start(start);
        for (const k of pageKeys)
            a.page(k);
        for (const e of eventNames)
            a.track(e);
        check(b.scripts.length === 0, 'a script was added before consent');
        check(b.commands().length === 0, 'commands were queued before consent');
        check(a.getSnapshot().consent === 'unknown', 'consent should be unknown');
    });
    scenario('diagnose() is inert before and after consent choices', {}, (b, make) => {
        const a = make();
        const state = () => JSON.stringify([b.scripts.length, b.commands(), b.cookies, [...b.map], a.getSnapshot()]);
        const fresh = state();
        a.diagnose(start);
        check(state() === fresh, 'diagnose() changed state before start()');
        a.start(start);
        const started = state();
        a.diagnose(start);
        a.diagnose('definitely_unregistered_route');
        check(state() === started, 'diagnose() changed state after start()');
        a.setConsent('denied');
        const declined = state();
        a.diagnose(start);
        check(state() === declined, 'diagnose() changed state after a consent choice');
    });
    scenario('decline persists and nothing loads on the next visit', {}, (b, make) => {
        const a = make();
        a.start(start);
        a.setConsent('denied');
        check(JSON.parse(b.map.get(key)).choice === 'denied', 'decline was not persisted');
        check(b.win[off] === true, 'ga-disable flag not set after decline');
        revisit({ [key]: b.map.get(key) }, (b2, make2) => {
            make2().start(start);
            check(b2.scripts.length === 0 && b2.commands().length === 0, 'tag loaded after a persisted decline');
        });
    });
    scenario('grant loads one script and sends one safe page view with no private data', {}, (b, make) => {
        const a = make();
        a.start(start);
        a.setConsent('granted');
        a.setConsent('granted');
        check(b.scripts.length === 1, 'expected exactly one script');
        check(b.events().length === 0, 'an event was sent before the script loaded');
        b.load();
        const views = b.events().filter(e => e[1] === 'page_view');
        check(views.length === 1, `expected one page_view, got ${views.length}`);
        noLeaks(b);
    });
    scenario('pre-consent navigation and events are never replayed after grant', {}, (b, make) => {
        const a = make();
        a.start(start);
        for (const k of pageKeys)
            a.page(k);
        for (const e of eventNames)
            a.track(e);
        if (pageKeys.length)
            a.page(start);
        a.setConsent('granted');
        b.load();
        check(b.events().length === 1 && b.events()[0][1] === 'page_view', `expected only the current page view, got ${JSON.stringify(b.events().map(e => e[1]))}`);
    });
    scenario('duplicate consecutive navigation is not double counted', {}, (b, make) => {
        const a = make();
        a.start(start);
        a.setConsent('granted');
        b.load();
        check(a.page(start) === false, 'duplicate page() returned true');
        check(b.events().length === 1, 'duplicate page view was sent');
    });
    scenario('unregistered events and parameters are rejected', {}, (b, make) => {
        const a = make();
        a.start(start);
        a.setConsent('granted');
        b.load();
        const before = b.events().length;
        check(a.track('definitely_unregistered_event') === false, 'unregistered event accepted');
        for (const e of eventNames) {
            check(a.track(e, { email: 'someone@example.com' }) === false, `${e}: unknown parameter accepted`);
            check(a.track(e, { send_to: 'G-OTHER' }) === false, `${e}: send_to override accepted`);
        }
        check(b.events().length === before, 'a rejected event was sent');
    });
    scenario('withdrawal stops tracking immediately and clears only owned cookies', {}, (b, make) => {
        const a = make();
        a.start(start);
        a.setConsent('granted');
        b.load();
        a.setConsent('denied');
        check(b.win[off] === true, 'ga-disable flag not set after withdrawal');
        for (const e of eventNames)
            check(a.track(e) === false, 'event accepted after withdrawal');
        for (const k of pageKeys)
            check(a.page(k) === false, 'page view accepted after withdrawal');
        check(b.cookies.length > 0 && b.cookies.every(c => c.startsWith('bt_gtestkit01_ga')), 'cookie clearing touched non-owned cookies');
        check(b.cookies.every(c => !c.startsWith('_ga=') && !c.startsWith('bt_other')), 'legacy or unrelated cookies were touched');
    });
    scenario('withdrawal while the script is loading never queues config or events', {}, (b, make) => {
        const a = make();
        a.start(start);
        a.setConsent('granted');
        a.setConsent('denied');
        b.load();
        check(b.events().length === 0 && !b.commands().some(c => c[0] === 'config'), 'config or event queued after withdrawal');
    });
    scenario('consent version, expiry and corrupt records fail closed', {}, () => {
        for (const saved of [consentRecord('granted', `${version}-old`), consentRecord('granted', version, Date.now() - 1000), 'not json']) {
            revisit({ [key]: saved }, (b2, make2) => {
                make2().start(start);
                check(b2.scripts.length === 0, 'tag loaded from a stale or invalid consent record');
            });
        }
    });
    scenario('a valid persisted grant loads exactly once on the next visit', {}, () => {
        revisit({ [key]: consentRecord('granted', version) }, (b2, make2) => {
            make2().start(start);
            b2.load();
            check(b2.scripts.length === 1 && b2.events().length === 1, 'persisted grant did not produce one script and one page view');
            noLeaks(b2);
        });
    });
    scenario('storage unavailable keeps the page working with session-only consent', { blocked: true }, (b, make) => {
        const a = make();
        a.start(start);
        a.setConsent('granted');
        b.load();
        check(b.events().length === 1, 'session consent did not work with blocked storage');
        a.setConsent('denied');
        check(a.track(eventNames[0] ?? 'x') === false, 'tracking continued after decline');
    });
    scenario('cross-tab grant, withdrawal and clear are applied', {}, (b, make) => {
        const a = make();
        a.start(start);
        b.storeEvent(consentRecord('granted', version), key);
        b.load();
        check(b.events().length === 1, 'cross-tab grant not applied');
        b.storeEvent(consentRecord('denied', version), key);
        check(b.win[off] === true, 'cross-tab withdrawal not applied');
        b.storeEvent(null, null);
        check(a.getSnapshot().consent === 'unknown', 'storage clear not applied');
    });
    scenario('hostnames outside allowedHosts never load', { host: 'preview.invalid' }, (b, make) => {
        const a = make();
        a.start(start);
        a.setConsent('granted');
        check(b.scripts.length === 0 && a.getSnapshot().status === 'disabled', 'tag loaded on a non-allowlisted host');
    });
    scenario('plain http never loads', { protocol: 'http:' }, (b, make) => {
        const a = make();
        a.start(start);
        a.setConsent('granted');
        check(b.scripts.length === 0, 'tag loaded over http');
    });
    scenario('an unregistered (sensitive) route stops tracking for the document', {}, (b, make) => {
        const a = make();
        a.start(start);
        a.setConsent('granted');
        b.load();
        check(a.page('definitely_unregistered_route') === false, 'unregistered route accepted');
        check(b.win[off] === true && a.getSnapshot().status === 'disabled', 'client did not fail closed on an unregistered route');
        a.page(start);
        check(b.events().length === 1, 'tracking resumed after an unregistered route');
    });
    scenario('an existing Google tag is never taken over', { existing: true }, (b, make) => {
        const a = make();
        a.start(start);
        a.setConsent('granted');
        check(b.scripts.length === 0 && a.getSnapshot().status === 'error', 'existing tag was not treated as an error');
    });
    return results;
}
