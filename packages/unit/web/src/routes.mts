import {assert, AssertionException} from "@typesec/the";
import type {PathEntry} from "@typesec/unit";
import type {BunRequest} from "bun";

const METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] as const;

/**
 * An HTTP method that a route file can select.
 *
 * @category routing
 */
export type Method = (typeof METHODS)[number];

/**
 * Answers one request.
 *
 * @category routing
 */
export type RouteHandler = (request: BunRequest) => Response | Promise<Response>;

/**
 * The handlers of one path, by method.
 *
 * @category routing
 */
export type RouteHandlers = Partial<Record<Method, RouteHandler>>;

/**
 * A route file and the requests that it handles.
 *
 * @category routing
 */
export type Route = {
    /** The path for `Bun.serve`, for example `/users/:id`. */
    readonly pattern: string;
    /** `undefined` means every method without a file of its own, except OPTIONS. */
    readonly method: Method | undefined;
    /** The name of the `[...name]` parameter. `Bun.serve` does not supply its value. */
    readonly rest: string | undefined;
    readonly file: string;
};

/**
 * Converts a path such as `users/[id]/@get` to a route.
 *
 * @category routing
 */
export function parseRoute({path, file}: PathEntry): Route {
    const segments = path.split("/");
    const last = segments.at(-1);
    let method: Method | undefined;
    let rest: string | undefined;

    if (last?.startsWith("@")) {
        method = METHODS.find((name) => name.toLowerCase() === last.slice(1));
        assert(method, new AssertionException(`Unknown HTTP method "${last}" in "${file}"`));
        segments.pop();
    } else if (last === "index") {
        segments.pop();
    }

    const pattern = segments.map((segment, position) => {
        const [, dots, name] = /^\[(\.{3})?(\w+)\]$/.exec(segment) ?? [];

        if (!name) {
            assert(!/[@[\]:*]/.test(segment), new AssertionException(`Invalid path segment "${segment}" in "${file}"`));

            return segment;
        }

        if (!dots) {
            return `:${name}`;
        }

        assert(
            position === segments.length - 1,
            new AssertionException(`"${segment}" must be the last path segment in "${file}"`),
        );

        rest = name;

        return "*";
    });

    return {pattern: `/${pattern.join("/")}`, method, rest, file};
}

/**
 * Creates the `routes` option of `Bun.serve`.
 * If two files handle the same requests, the function throws an error.
 *
 * @category routing
 */
export function createRoutes(
    entries: PathEntry[],
    handle: (route: Route) => RouteHandler,
): Record<string, RouteHandlers> {
    const table: Record<string, RouteHandlers> = {};
    // Parameter names do not distinguish routes: `/users/:id` and `/users/:name` match the same requests.
    const groups = Map.groupBy(entries.map(parseRoute), ({pattern}) => pattern.replace(/:\w+/g, ":"));

    for (const routes of groups.values()) {
        const [first] = routes;
        const files = new Map<Method | undefined, Route>();

        for (const route of routes) {
            assert(
                route.pattern === first?.pattern && route.rest === first.rest,
                new AssertionException(`"${first?.file}" and "${route.file}" use different names for one parameter`),
            );

            const existing = files.get(route.method);
            assert(
                !existing,
                new AssertionException(
                    `"${existing?.file}" and "${route.file}" handle the same requests to "${route.pattern}"`,
                ),
            );

            files.set(route.method, route);
        }

        if (first) {
            table[first.pattern] = createHandlers(first.pattern, files, handle);
        }
    }

    return table;
}

function createHandlers(
    pattern: string,
    files: Map<Method | undefined, Route>,
    handle: (route: Route) => RouteHandler,
): RouteHandlers {
    const handlers: RouteHandlers = {};
    const fallback = files.get(undefined);
    let other: RouteHandler | undefined;

    if (fallback) {
        other = handle(fallback);
    } else if (!pattern.endsWith("*")) {
        const allow = METHODS.filter((name) => files.has(name) || (name === "HEAD" && files.has("GET"))).join(", ");
        other = () => new Response(null, {status: 405, headers: {allow}});
    }

    for (const name of METHODS) {
        const route = files.get(name);

        if (route) {
            handlers[name] = handle(route);
            continue;
        }

        // `Bun.serve` answers HEAD with the GET handler and sends OPTIONS without a handler to a catch-all route.
        const delegated = name === "OPTIONS" || (name === "HEAD" && files.has("GET"));

        if (other && !delegated) {
            handlers[name] = other;
        }
    }

    return handlers;
}

/**
 * Adds the decoded value of the `[...name]` parameter to `request.params`.
 *
 * @category routing
 */
export function assignRest(request: BunRequest, {pattern, rest}: Route): void {
    if (rest) {
        const position = pattern.split("/").length - 1;
        const segments = new URL(request.url).pathname.split("/").slice(position);

        Object.assign(request.params, {[rest]: segments.map((segment) => decodeURIComponent(segment)).join("/")});
    }
}
