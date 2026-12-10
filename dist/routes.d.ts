/**
 * Builds a pure pathname -> page key resolver from a static route table, e.g.
 * `{'/': 'home', '/items': 'listing', '/items/:id': 'detail'}`.
 * - Only the pathname is ever considered; query strings and hashes are discarded before matching.
 * - `:name` matches exactly one non-empty path segment; there are no wildcards or regular expressions.
 * - Anything unmatched resolves to 'unregistered', which is deliberately not a registered page key, so the
 *   client stops for the document instead of reporting an unknown route.
 */
export declare function createRouteResolver<const R extends Readonly<Record<string, string>>>(routes: R): (pathname: string) => R[keyof R] | 'unregistered';
