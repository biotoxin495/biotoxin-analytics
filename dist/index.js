import { consentDaysProblem, diagnoseOptions, eventProblem, gateCode, pageProblem } from './diagnostics.js';
export { diagnoseOptions } from './diagnostics.js';
export { createRouteResolver } from './routes.js';
/** Identity helpers that preserve literal types so page keys and event parameters are checked at compile time. */
export const definePages = (pages) => pages;
export const defineEvents = (events) => events;
const DEFAULT_DENIED = { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
const GRANTED = { ...DEFAULT_DENIED, analytics_storage: 'granted' };
const BASE = Object.freeze({ consent: 'unknown', status: 'disabled', settingsOpen: false });
export const serverSnapshot = () => BASE;
const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const OWNER = Symbol.for('@biotoxin/analytics.owner');
export function createAnalytics(options) {
    // Copy configuration so consumer mutation can't replace the allowlist at runtime.
    const o = { ...options, allowedHosts: [...options.allowedHosts] };
    const pages = new Map();
    for (const [key, p] of Object.entries(o.pages)) {
        const bad = pageProblem(key, p);
        if (bad)
            throw new Error(bad.message);
        pages.set(key, { ...p });
    }
    const schemas = new Map();
    for (const [event, defs] of Object.entries(o.events ?? {})) {
        const bad = eventProblem(event, defs);
        if (bad)
            throw new Error(bad.message);
        const params = new Map();
        for (const [name, rule] of Object.entries(defs))
            params.set(name, rule.type === 'enum' ? { type: 'enum', values: [...rule.values] } : rule.type === 'number' ? { ...rule } : { type: 'boolean' });
        schemas.set(event, params);
    }
    const id = o.measurementId?.trim() ?? '';
    const version = o.consentVersion ?? '1';
    const days = o.consentDays ?? 180;
    const badDays = consentDaysProblem(days);
    if (badDays)
        throw new Error(badDays.message);
    const key = `biotoxin.analytics.${id}.consent`;
    const prefix = `bt_${id.replace(/[^A-Z0-9]/g, '').toLowerCase()}`;
    const disableKey = `ga-disable-${id}`;
    const listeners = new Set();
    let snapshot = BASE;
    let w, d;
    let started = false, stopped = false, installed = false, configured = false;
    let current, lastPage, lastLocation, currentReferrer;
    let expiry, expiryTimer;
    let script;
    const update = (patch) => {
        const next = Object.freeze({ ...snapshot, ...patch });
        if (next.consent === snapshot.consent && next.status === snapshot.status && next.settingsOpen === snapshot.settingsOpen)
            return;
        snapshot = next;
        listeners.forEach(fn => fn());
    };
    const readConsent = (raw) => {
        try {
            const rec = JSON.parse(raw ?? 'null');
            if (rec?.version === version && (rec.choice === 'granted' || rec.choice === 'denied') && Number.isFinite(rec.expires) && rec.expires > Date.now())
                return rec;
        }
        catch { }
        return undefined;
    };
    const command = (...args) => w?.gtag?.(...args);
    const clearCookies = () => {
        if (!d)
            return;
        // Only cookies owned by this package/property prefix; no other apps' cookies.
        try {
            for (const cookie of d.cookie.split(';')) {
                const name = cookie.trim().split('=')[0];
                if ([`${prefix}_ga`, `_${prefix}_ga`].some(base => name === base || name.startsWith(`${base}_`))) {
                    d.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax; Secure`;
                    if (w)
                        d.cookie = `${name}=; Max-Age=0; Path=/; Domain=${w.location.hostname}; SameSite=Lax; Secure`;
                }
            }
        }
        catch { }
    };
    const stopSending = () => {
        if (w)
            w[disableKey] = true;
        if (configured)
            command('consent', 'update', DEFAULT_DENIED);
        lastPage = undefined;
        lastLocation = undefined;
        currentReferrer = undefined;
        clearCookies();
    };
    const apply = (record) => {
        if (stopped || !w)
            return;
        if (expiryTimer !== undefined)
            w.clearTimeout(expiryTimer);
        expiry = record?.expires;
        const choice = record?.choice ?? 'unknown';
        if (choice !== 'granted')
            stopSending();
        update({ consent: choice });
        if (choice === 'granted')
            activate();
        if (expiry !== undefined) {
            const tick = () => { if (!w || expiry === undefined || stopped)
                return; const remaining = expiry - Date.now(); if (remaining <= 0)
                apply(undefined);
            else
                expiryTimer = w.setTimeout(tick, Math.min(remaining, 2_147_000_000)); };
            tick();
        }
    };
    const fresh = () => { if (expiry !== undefined && expiry <= Date.now())
        apply(undefined); return snapshot.consent === 'granted'; };
    const meta = () => {
        const p = current ? pages.get(current) : undefined;
        if (!p || !w)
            return undefined;
        return { page_location: w.location.origin + p.path, page_title: p.title, page_referrer: currentReferrer ?? referrerOrigin(d?.referrer ?? '') };
    };
    const sendPage = () => {
        if (!configured || !current || lastPage === current || stopped || !fresh())
            return false;
        currentReferrer = lastLocation ?? referrerOrigin(d?.referrer ?? '');
        const m = meta();
        if (!m)
            return false;
        command('set', m);
        command('event', 'page_view', { ...m, send_to: id });
        lastPage = current;
        lastLocation = m.page_location;
        return true;
    };
    function activate() {
        if (!w || !d || !meta() || stopped || snapshot.consent !== 'granted' || snapshot.status === 'error')
            return;
        w[disableKey] = false;
        if (installed) {
            if (snapshot.status === 'ready')
                configure();
            return;
        }
        // Never take over an existing tag or data layer. Remove legacy tags first.
        if (w.gtag || w.dataLayer?.length || d.querySelector('script[src*="googletagmanager.com/"]')) {
            w[disableKey] = true;
            update({ status: 'error' });
            return;
        }
        w.dataLayer = [];
        w.gtag = function () { w.dataLayer.push(arguments); };
        installed = true;
        // No measurement commands are queued until the script loads and consent is still valid.
        command('consent', 'default', DEFAULT_DENIED);
        command('set', 'send_page_view', false);
        script = d.createElement('script');
        script.async = true;
        script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
        if (o.nonce)
            script.nonce = o.nonce;
        script.onload = () => { if (!stopped) {
            update({ status: 'ready' });
            if (fresh())
                activate();
        } };
        script.onerror = () => { stopSending(); update({ status: 'error' }); };
        update({ status: 'loading' });
        try {
            d.head.appendChild(script);
        }
        catch {
            stopSending();
            update({ status: 'error' });
        }
    }
    function configure() {
        if (!w || !fresh() || stopped || !meta())
            return;
        command('consent', 'update', GRANTED);
        if (!configured) {
            command('js', new Date());
            command('set', meta());
            command('config', id, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false, cookie_domain: 'none', cookie_prefix: prefix, cookie_expires: Math.floor(days * 86400), cookie_update: false, ...meta(), ...(o.debug ? { debug_mode: true } : {}) });
            configured = true;
        }
        sendPage();
    }
    function onStorage(e) { if (e.key === key || e.key === null)
        apply(readConsent(e.key === null ? null : e.newValue)); }
    function onResume() { fresh(); }
    const client = {
        start(pageKey) {
            if (started || stopped || typeof window === 'undefined' || typeof document === 'undefined')
                return;
            started = true;
            if (gateCode(o, id, window.location.hostname, window.location.protocol))
                return;
            if (!pages.has(pageKey))
                return;
            w = window;
            d = document;
            if (w[OWNER] && w[OWNER] !== client) {
                w = undefined;
                d = undefined;
                return;
            }
            w[OWNER] = client;
            current = pageKey;
            w[disableKey] = true;
            update({ status: 'idle' });
            let saved;
            try {
                saved = readConsent(w.localStorage.getItem(key));
            }
            catch { }
            w.addEventListener('storage', onStorage);
            w.addEventListener('focus', onResume);
            d.addEventListener('visibilitychange', onResume);
            apply(saved);
        },
        page(pageKey) {
            if (!pages.has(pageKey)) {
                client.stop();
                return false;
            }
            if (!started || stopped || !w)
                return false;
            current = pageKey;
            return sendPage();
        },
        track(event, params = {}) {
            if (!w || stopped || !configured || snapshot.status !== 'ready' || !fresh() || !current || !schemas.has(event))
                return false;
            const schema = schemas.get(event);
            const sanitized = {};
            for (const [name, v] of Object.entries(params)) {
                const rule = schema.get(name);
                if (!rule)
                    return false;
                if (rule.type === 'enum' && typeof v === 'string' && rule.values.includes(v))
                    sanitized[name] = v;
                else if (rule.type === 'number' && typeof v === 'number' && Number.isFinite(v) && v >= rule.min && v <= rule.max)
                    sanitized[name] = v;
                else if (rule.type === 'boolean' && typeof v === 'boolean')
                    sanitized[name] = v ? 1 : 0;
                else
                    return false;
            }
            const p = meta();
            if (!p)
                return false;
            command('event', event, { ...sanitized, ...p, send_to: id });
            return true;
        },
        setConsent(choice) {
            if (!w || stopped || (choice !== 'granted' && choice !== 'denied'))
                return;
            const record = { version, choice, expires: Date.now() + days * 86400000 };
            try {
                w.localStorage.setItem(key, JSON.stringify(record));
            }
            catch { }
            update({ settingsOpen: false });
            apply(record);
        },
        openSettings() { if (w && !stopped)
            update({ settingsOpen: true }); },
        closeSettings() { update({ settingsOpen: false }); },
        subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; },
        getSnapshot() { return snapshot; },
        stop() {
            if (stopped)
                return;
            stopped = true;
            stopSending();
            if (w) {
                if (expiryTimer !== undefined)
                    w.clearTimeout(expiryTimer);
                w.removeEventListener('storage', onStorage);
                w.removeEventListener('focus', onResume);
            }
            d?.removeEventListener('visibilitychange', onResume);
            update({ status: 'disabled', settingsOpen: false });
        },
        diagnose(pageKey) {
            // Read-only: inspects globals but never writes, listens, loads or sends.
            const win = typeof window === 'undefined' ? undefined : window;
            const doc = typeof document === 'undefined' ? undefined : document;
            if (!win || !doc)
                return diagnoseOptions(o, {}, pageKey);
            let storage = 'available';
            try {
                win.localStorage.getItem(key);
            }
            catch {
                storage = 'unavailable';
            }
            const ours = installed && win[OWNER] === client;
            return diagnoseOptions(o, {
                hostname: win.location.hostname, protocol: win.location.protocol, storage,
                existingGoogleTag: !ours && !!(win.gtag || win.dataLayer?.length || doc.querySelector('script[src*="googletagmanager.com/"]')),
                duplicateClient: !!win[OWNER] && win[OWNER] !== client,
            }, pageKey);
        }
    };
    return client;
}
function referrerOrigin(value) {
    try {
        const u = new URL(value);
        return ['https:', 'http:'].includes(u.protocol) ? u.origin + '/' : '';
    }
    catch {
        return '';
    }
}
