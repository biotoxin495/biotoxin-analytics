const SEGMENT = /^[a-z0-9_-]+$/i;
const PARAM = /^:[a-z][a-z0-9_]*$/i;
/**
 * Builds a pure pathname -> page key resolver from a static route table, e.g.
 * `{'/': 'home', '/items': 'listing', '/items/:id': 'detail'}`.
 * - Only the pathname is ever considered; query strings and hashes are discarded before matching.
 * - `:name` matches exactly one non-empty path segment; there are no wildcards or regular expressions.
 * - Anything unmatched resolves to 'unregistered', which is deliberately not a registered page key, so the
 *   client stops for the document instead of reporting an unknown route.
 */
export function createRouteResolver<const R extends Readonly<Record<string, string>>>(routes: R): (pathname: string) => R[keyof R] | 'unregistered' {
  const compiled: Array<{segments: readonly string[]; key: string}> = [];
  for (const [pattern, key] of Object.entries(routes)) {
    if (!pattern.startsWith('/') || pattern.includes('//') || (pattern.length > 1 && pattern.endsWith('/'))) throw new Error(`Invalid route pattern: ${pattern}`);
    const segments = pattern === '/' ? [] : pattern.slice(1).split('/');
    if (segments.some(s => !SEGMENT.test(s) && !PARAM.test(s))) throw new Error(`Invalid route pattern: ${pattern}`);
    compiled.push({segments, key});
  }
  return pathname => {
    const clean = String(pathname).split(/[?#]/, 1)[0];
    const parts = clean === '/' || clean === '' ? [] : clean.replace(/\/$/, '').slice(1).split('/');
    const hit = compiled.find(r => r.segments.length === parts.length && r.segments.every((s, i) => s.startsWith(':') ? parts[i].length > 0 : s === parts[i]));
    return (hit?.key ?? 'unregistered') as R[keyof R] | 'unregistered';
  };
}
