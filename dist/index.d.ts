import { type DiagnosticReport } from './diagnostics.js';
export { diagnoseOptions } from './diagnostics.js';
export type { Diagnostic, DiagnosticCode, DiagnosticReport, DiagnosticRuntime, DiagnosticSeverity } from './diagnostics.js';
export { createRouteResolver } from './routes.js';
/** Public route labels and enumerated event values must be developer-authored, never user input. */
export type Consent = 'unknown' | 'granted' | 'denied';
export type Status = 'disabled' | 'idle' | 'loading' | 'ready' | 'error';
export type Page = Readonly<{
    path: string;
    title: string;
}>;
export type Parameter = {
    type: 'enum';
    values: readonly string[];
} | {
    type: 'number';
    min: number;
    max: number;
} | {
    type: 'boolean';
};
export type EventSchema = Readonly<Record<string, Readonly<Record<string, Parameter>>>>;
export type Snapshot = Readonly<{
    consent: Consent;
    status: Status;
    settingsOpen: boolean;
}>;
export type Pages = Readonly<Record<string, Page>>;
/** Registered page keys of a registry (see definePages). */
export type PageKey<P extends Pages = Pages> = Extract<keyof P, string>;
type ParamValue<R> = R extends {
    type: 'enum';
    values: readonly (infer V)[];
} ? V : R extends {
    type: 'number';
} ? number : R extends {
    type: 'boolean';
} ? boolean : never;
/** Parameters accepted for one event. Broad (string-keyed) schemas fall back to the legacy loose record. */
export type EventParams<D> = string extends keyof D ? Readonly<Record<string, unknown>> : {
    readonly [K in keyof D]?: ParamValue<D[K]>;
};
export type Options<P extends Pages = Pages, E extends EventSchema = EventSchema> = {
    measurementId?: string;
    /** Explicit production opt-in; no collection unless true. */
    enabled?: boolean;
    /** Exact allowed hostnames, without scheme or port. Required when enabled. */
    allowedHosts: readonly string[];
    /** Bump to request fresh consent when purposes or notice change. */
    consentVersion?: string;
    consentDays?: number;
    /** Static allowlist; select page keys on navigation. */
    pages: P;
    events?: E;
    debug?: boolean;
    /** Optional CSP nonce for the script. */
    nonce?: string;
};
export interface Analytics<P extends Pages = Pages, E extends EventSchema = EventSchema> {
    start(pageKey: PageKey<P>): void;
    page(pageKey: PageKey<P>): boolean;
    track<K extends Extract<keyof E, string>>(event: K, params?: EventParams<E[K]>): boolean;
    setConsent(choice: 'granted' | 'denied'): void;
    openSettings(): void;
    closeSettings(): void;
    subscribe(listener: () => void): () => void;
    getSnapshot(): Snapshot;
    /** Stop collection for the document lifetime, e.g. on entering a private route. */
    stop(): void;
    /**
     * Read-only configuration/runtime report with stable codes. Never loads a tag, writes storage or cookies,
     * attaches listeners or sends anything, regardless of consent.
     */
    diagnose(pageKey?: PageKey<P>): DiagnosticReport;
}
/** Identity helpers that preserve literal types so page keys and event parameters are checked at compile time. */
export declare const definePages: <const P extends Pages>(pages: P) => P;
export declare const defineEvents: <const E extends EventSchema>(events: E) => E;
export declare const serverSnapshot: () => Snapshot;
export declare function createAnalytics<const P extends Pages = Pages, const E extends EventSchema = EventSchema>(options: Options<P, E>): Analytics<P, E>;
