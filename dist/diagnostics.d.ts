import type { EventSchema, Options, Page, Parameter } from './index.js';
/**
 * Configuration validation shared by createAnalytics() (which throws on the first problem)
 * and the diagnostics API (which reports every problem with a stable code).
 * Nothing in this module touches the network, storage writes, cookies or the DOM, and no
 * diagnostic message ever contains a measurement ID, page title, referrer or user data.
 */
export type DiagnosticCode = 'disabled' | 'missing_measurement_id' | 'invalid_measurement_id' | 'missing_allowed_hosts' | 'invalid_allowed_host' | 'host_not_allowed' | 'insecure_protocol' | 'no_pages' | 'invalid_page' | 'unregistered_page' | 'invalid_event' | 'invalid_consent_days' | 'consent_storage_unavailable' | 'browser_unavailable' | 'existing_google_tag' | 'duplicate_client';
export type DiagnosticSeverity = 'error' | 'warning' | 'info';
export type Diagnostic = Readonly<{
    code: DiagnosticCode;
    severity: DiagnosticSeverity;
    message: string;
    subject?: string;
}>;
export type DiagnosticReport = Readonly<{
    /** True when there is no error-severity issue. */
    ok: boolean;
    /** Whether start() would be allowed to proceed (still subject to consent); null when the runtime host is unknown. */
    eligible: boolean | null;
    issues: readonly Diagnostic[];
}>;
/** Facts about the running document; all optional so diagnostics also work at build time and in SSR. */
export type DiagnosticRuntime = Readonly<{
    hostname?: string;
    protocol?: string;
    storage?: 'available' | 'unavailable';
    existingGoogleTag?: boolean;
    duplicateClient?: boolean;
}>;
type Problem = Readonly<{
    code: 'invalid_page' | 'invalid_event' | 'invalid_consent_days';
    subject?: string;
    message: string;
}>;
export declare const MEASUREMENT_ID: RegExp;
export declare const EVENT: RegExp;
export declare const RESERVED: RegExp;
export declare const BLOCKED_PARAM: RegExp;
export declare const STATIC_TOKEN: RegExp;
export declare const STATIC_PATH: RegExp;
/** Returns a problem for an invalid static page definition. Messages are kept stable for existing consumers. */
export declare function pageProblem(key: string, page: Page): Problem | undefined;
/** Returns a problem for an invalid custom event schema (name, parameter names, enum values, ranges). */
export declare function eventProblem(event: string, defs: Readonly<Record<string, Parameter>>): Problem | undefined;
export declare function consentDaysProblem(days: number): Problem | undefined;
/**
 * The runtime gate used by start(). Order mirrors the original short-circuit chain; no side effects.
 * Returns the first failing code, or undefined when collection may proceed (subject to consent).
 */
export declare function gateCode(o: {
    enabled?: boolean;
    allowedHosts: readonly string[];
}, id: string, hostname: string, protocol: string): 'disabled' | 'invalid_measurement_id' | 'host_not_allowed' | 'insecure_protocol' | undefined;
/** Reports every configuration issue with a stable code. Pure: never loads a tag, reads cookies or sends data. */
export declare function diagnoseOptions(options: Options<any, any>, runtime?: DiagnosticRuntime, pageKey?: string): DiagnosticReport;
export type { EventSchema };
