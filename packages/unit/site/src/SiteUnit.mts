import {type LoadedRoute, type Method, type RouteHandler, type RouteTable, WebUnit} from "@unit/web";

/**
 * Describes a web unit for a site that people and search engines visit.
 * It handles the same route files as `WebUnit` and gives each page one address:
 * `/users/` redirects to `/users` with the status 308 if the route `/users` exists. The redirect keeps the query.
 * For an API, use `WebUnit`, which answers 404 to an address with an extra slash.
 *
 * @category unit
 * @example unit(SiteUnit, {indexer: index(import.meta), environment: {}})
 * @see WebUnit
 */
export class SiteUnit extends WebUnit {
    protected override createRoutes(routes: LoadedRoute[]): RouteTable {
        return this.withSlashRedirects(super.createRoutes(routes));
    }

    /**
     * Adds a redirect from the address with a final slash to each route.
     * A catch-all route gets no redirect, because the slash can be a part of its value.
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
