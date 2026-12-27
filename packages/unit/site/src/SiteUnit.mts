import {type LoadedRoute, type Method, type RouteHandler, type RouteTable, type WebEnv, WebUnit} from "@unit/web";

/**
 * Extends `WebUnit` with 308 redirects that remove a trailing slash.
 * For example, `/users/?page=2` redirects to `/users?page=2`. The redirect preserves the query.
 * The unit skips the root, wildcard patterns and patterns with a matching nested wildcard.
 * It uses the same settings and request pipelines as `WebUnit`.
 *
 * A redirect sets `Location` directly. It bypasses the route pipeline and its response headers.
 * An explicit OPTIONS handler also gets a redirect for the path with a trailing slash.
 * Send CORS preflight requests to the canonical path.
 *
 * @category unit
 * @example const site = unit(SiteUnit, {indexer})
 * @see WebUnit
 */
export class SiteUnit<TEnv extends WebEnv = WebEnv> extends WebUnit<TEnv> {
    protected override createRoutes(routes: LoadedRoute[]): RouteTable {
        return this.withSlashRedirects(super.createRoutes(routes));
    }

    /**
     * Adds a redirect for each method in the route table of an eligible path.
     * A literal `pattern + "/*"` entry suppresses the redirect for every method,
     * even when the wildcard handles only OPTIONS. The comparison includes parameter names.
     *
     * @category unit
     */
    protected withSlashRedirects(table: RouteTable): RouteTable {
        const redirects: RouteTable = {};

        for (const [pattern, handlers] of Object.entries(table)) {
            if (pattern === "/" || pattern.endsWith("*") || `${pattern}/*` in table) {
                continue;
            }

            const methods = Object.keys(handlers) as Method[];
            redirects[`${pattern}/`] = Object.fromEntries(methods.map((method) => [method, redirectWithoutSlash]));
        }

        return {...table, ...redirects};
    }
}

const redirectWithoutSlash: RouteHandler = (request) => {
    const {pathname, search} = new URL(request.url);
    // The path `/\host/` becomes `//host/`, which a browser would open as another site.
    const location = pathname.replace(/^\/+/, "/").slice(0, -1) + search;

    return new Response(null, {status: 308, headers: {location}});
};
