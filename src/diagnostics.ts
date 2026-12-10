import type {EventSchema, Options, Page, Parameter} from './index.js';

/**
 * Configuration validation shared by createAnalytics() (which throws on the first problem)
 * and the diagnostics API (which reports every problem with a stable code).
 * Nothing in this module touches the network, storage writes, cookies or the DOM, and no
 * diagnostic message ever contains a measurement ID, page title, referrer or user data.
 */
export type DiagnosticCode =
  | 'disabled' | 'missing_measurement_id' | 'invalid_measurement_id'
  | 'missing_allowed_hosts' | 'invalid_allowed_host' | 'host_not_allowed' | 'insecure_protocol'
  | 'no_pages' | 'invalid_page' | 'unregistered_page' | 'invalid_event' | 'invalid_consent_days'
  | 'consent_storage_unavailable' | 'browser_unavailable' | 'existing_google_tag' | 'duplicate_client';
export type DiagnosticSeverity = 'error' | 'warning' | 'info';
export type Diagnostic = Readonly<{code: DiagnosticCode; severity: DiagnosticSeverity; message: string; subject?: string}>;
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

type Problem = Readonly<{code: 'invalid_page' | 'invalid_event' | 'invalid_consent_days'; subject?: string; message: string}>;

export const MEASUREMENT_ID = /^G-[A-Z0-9]{6,20}$/;
export const EVENT = /^[a-z][a-z0-9_]{0,39}$/;
export const RESERVED = /^(ga_|google_|firebase_|gtag\b|page_view$|session_start$|first_visit$|user_engagement$|screen_view$|click$|scroll$|file_download$|form_start$|form_submit$|search$|error$)/;
export const BLOCKED_PARAM = /^(?:user_id|client_id|session_id|page_.*|link_.*|file_.*|search_term|email|phone|name|address|url|ip|token|send_to|debug_mode|currency|value|event_.*|ga_.*|google_.*|firebase_.*)$/i;
export const STATIC_TOKEN = /^[A-Za-z0-9_-]{1,64}$/;
export const STATIC_PATH = /^\/(?:[a-zA-Z0-9_/-]*)(?:#[a-zA-Z0-9_/-]+)?$/;
const HOSTNAME = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

/** Returns a problem for an invalid static page definition. Messages are kept stable for existing consumers. */
export function pageProblem(key: string, page: Page): Problem | undefined {
  const bad = !STATIC_TOKEN.test(key) || typeof page?.path !== 'string' || typeof page.title !== 'string'
    || !STATIC_PATH.test(page.path) || page.path.startsWith('//') || page.path.includes('//#')
    || !page.title.trim() || page.title.length > 100 || /[@<>\r\n]/.test(page.title);
  return bad ? {code: 'invalid_page', subject: key, message: `Invalid static page definition: ${key}`} : undefined;
}

/** Returns a problem for an invalid custom event schema (name, parameter names, enum values, ranges). */
export function eventProblem(event: string, defs: Readonly<Record<string, Parameter>>): Problem | undefined {
  const fail = (message: string): Problem => ({code: 'invalid_event', subject: event, message});
  if (!EVENT.test(event) || RESERVED.test(event)) return fail(`Invalid custom event: ${event}`);
  if (defs === null || typeof defs !== 'object') return fail(`Invalid custom event: ${event}`);
  if (Object.keys(defs).length > 20) return fail(`Too many parameters: ${event}`);
  for (const [name, rule] of Object.entries(defs)) {
    if (!EVENT.test(name) || BLOCKED_PARAM.test(name)) return fail(`Invalid parameter: ${name}`);
    if (rule?.type === 'enum') {
      if (!Array.isArray(rule.values) || !rule.values.length || rule.values.some(v => typeof v !== 'string' || !STATIC_TOKEN.test(v))) return fail(`Invalid enum: ${name}`);
    } else if (rule?.type === 'number') {
      if (!Number.isFinite(rule.min) || !Number.isFinite(rule.max) || rule.min > rule.max) return fail(`Invalid range: ${name}`);
    } else if (rule?.type !== 'boolean') return fail(`Unknown parameter type: ${name}`);
  }
  return undefined;
}

export function consentDaysProblem(days: number): Problem | undefined {
  return !Number.isFinite(days) || days <= 0 || days > 365
    ? {code: 'invalid_consent_days', message: 'consentDays must be between 0 and 365'} : undefined;
}

/**
 * The runtime gate used by start(). Order mirrors the original short-circuit chain; no side effects.
 * Returns the first failing code, or undefined when collection may proceed (subject to consent).
 */
export function gateCode(o: {enabled?: boolean; allowedHosts: readonly string[]}, id: string, hostname: string, protocol: string):
  'disabled' | 'invalid_measurement_id' | 'host_not_allowed' | 'insecure_protocol' | undefined {
  if (!o.enabled) return 'disabled';
  if (!MEASUREMENT_ID.test(id)) return 'invalid_measurement_id';
  if (!o.allowedHosts.includes(hostname)) return 'host_not_allowed';
  if (protocol !== 'https:') return 'insecure_protocol';
  return undefined;
}

const MESSAGES = {
  disabled: 'Analytics is disabled (enabled is not true); no tag will ever load.',
  missing_measurement_id: 'No measurement ID configured; no tag will ever load.',
  invalid_measurement_id: 'Measurement ID does not look like a GA4 ID (G-XXXXXXXX); no tag will ever load.',
  missing_allowed_hosts: 'allowedHosts is empty; analytics cannot run on any hostname.',
  host_not_allowed: 'The current hostname is not in allowedHosts; analytics stays off here (expected for previews and local builds).',
  insecure_protocol: 'The page is not served over https; analytics stays off.',
  no_pages: 'No static pages registered; start() will do nothing.',
  consent_storage_unavailable: 'Browser storage is unavailable; the consent choice will not persist beyond this page session.',
  browser_unavailable: 'No browser document available (server render or build time); runtime checks were skipped.',
  existing_google_tag: 'A Google tag or data layer already exists in this document; the package fails closed instead of taking it over.',
  duplicate_client: 'Another analytics client already owns this document; this client will not initialize.',
} as const;

/** Reports every configuration issue with a stable code. Pure: never loads a tag, reads cookies or sends data. */
export function diagnoseOptions(options: Options<any, any>, runtime: DiagnosticRuntime = {}, pageKey?: string): DiagnosticReport {
  const issues: Diagnostic[] = [];
  const add = (code: DiagnosticCode, severity: DiagnosticSeverity, message: string = MESSAGES[code as keyof typeof MESSAGES], subject?: string) =>
    issues.push(subject === undefined ? {code, severity, message} : {code, severity, message, subject});
  const enabled = options.enabled === true;
  const id = options.measurementId?.trim() ?? '';
  const hosts = Array.isArray(options.allowedHosts) ? options.allowedHosts : [];
  const soft = enabled ? 'error' : 'warning';

  if (!enabled) add('disabled', 'info');
  if (!id) add('missing_measurement_id', soft);
  else if (!MEASUREMENT_ID.test(id)) add('invalid_measurement_id', soft);
  if (!hosts.length) add('missing_allowed_hosts', soft);
  for (const host of hosts) if (typeof host !== 'string' || !HOSTNAME.test(host)) add('invalid_allowed_host', soft, 'allowedHosts entries must be bare lowercase hostnames (no scheme, port, path or wildcard).', typeof host === 'string' && host.length <= 80 ? host : undefined);
  const pages = Object.entries((options.pages ?? {}) as Record<string, Page>);
  if (!pages.length) add('no_pages', 'warning');
  for (const [key, page] of pages) { const p = pageProblem(key, page); if (p) add(p.code, 'error', p.message, key); }
  for (const [event, defs] of Object.entries((options.events ?? {}) as Record<string, Record<string, Parameter>>)) { const p = eventProblem(event, defs); if (p) add(p.code, 'error', p.message, event); }
  const days = consentDaysProblem(options.consentDays ?? 180); if (days) add(days.code, 'error', days.message);
  if (pageKey !== undefined && !pages.some(([key]) => key === pageKey)) add('unregistered_page', 'error', 'The current page key is not registered; the client will stop for this document.', pageKey.length <= 64 ? pageKey : undefined);

  let eligible: boolean | null = null;
  if (runtime.hostname !== undefined && runtime.protocol !== undefined) {
    const gate = gateCode({enabled, allowedHosts: hosts}, id, runtime.hostname, runtime.protocol);
    eligible = gate === undefined;
    if (gate === 'host_not_allowed' || gate === 'insecure_protocol') add(gate, 'warning');
    if (runtime.storage === 'unavailable') add('consent_storage_unavailable', 'warning');
    if (runtime.existingGoogleTag) add('existing_google_tag', 'error');
    if (runtime.duplicateClient) add('duplicate_client', 'error');
    // createAnalytics() would have thrown for these, and an unregistered key stops the client.
    if (eligible && issues.some(i => i.code === 'invalid_page' || i.code === 'invalid_event' || i.code === 'invalid_consent_days' || i.code === 'unregistered_page')) eligible = false;
  } else add('browser_unavailable', 'info');
  return Object.freeze({ok: !issues.some(i => i.severity === 'error'), eligible, issues: Object.freeze(issues)});
}

export type {EventSchema};
