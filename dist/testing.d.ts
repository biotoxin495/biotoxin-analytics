import { type Options } from './index.js';
/**
 * Offline privacy-regression fixtures. Nothing here talks to Google: a fake window/document records the
 * script tags and gtag commands the SDK would have issued, so any project can prove its own configuration
 * keeps the consent-first guarantees without GA credentials or a network.
 *
 * Node only (it installs temporary globals). Always call dispose() (runPrivacyRegression does so itself).
 */
export type FakeBrowserOptions = {
    host?: string;
    protocol?: string;
    /** Initial localStorage content. */
    storage?: Record<string, string>;
    /** Make every storage access throw. */
    blocked?: boolean;
    /** Pretend another Google tag already exists in the document. */
    existing?: boolean;
    /** Cookies visible to the SDK; defaults to a mix of legacy, owned and unrelated cookies. */
    cookies?: string;
};
export declare const FIXTURE_MEASUREMENT_ID = "G-TESTKIT01";
export declare const FIXTURE_SECRETS: Readonly<{
    query: "secrettoken";
    title: "Sensitive Title";
    referrerQuery: "private@example.com";
}>;
export declare function createFakeBrowser(options?: FakeBrowserOptions): {
    win: any;
    doc: any;
    map: Map<string, string>;
    scripts: any[];
    cookies: string[];
    timers: Map<number, {
        fn: () => void;
        ms: number;
    }>;
    commands: () => unknown[][];
    events: () => unknown[][];
    storeEvent(value: string | null, key?: string | null): void;
    load: () => any;
    fail: () => any;
    dispose(): void;
};
export type FakeBrowser = ReturnType<typeof createFakeBrowser>;
export type RegressionResult = Readonly<{
    name: string;
    passed: boolean;
    detail?: string;
}>;
export type RegressionOptions = {
    /** Hostname to simulate; defaults to the first allowedHosts entry. */
    hostname?: string;
    /** Registered page key to start on; defaults to the first registered page. */
    pageKey?: string;
};
/**
 * Runs the portfolio's privacy scenarios against a project's own page/event registry.
 * `makeOptions` must return a fresh copy of the project's real options (pages, events, allowedHosts, consentVersion).
 * measurementId and enabled are overridden with a synthetic ID: never pass or use a production property here.
 */
export declare function runPrivacyRegression(makeOptions: () => Options<any, any>, regression?: RegressionOptions): RegressionResult[];
