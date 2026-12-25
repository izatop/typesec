import {assert, AssertionException, object, ValidationException} from "@typesec/the";
import type {PathEntry} from "@typesec/unit";
import type {BunRequest} from "bun";

import {inout} from "./pipelines.mts";
import {type Method, MethodSchema, RoutePathSchema} from "./schema.mts";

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
 * The handlers of all paths. Each key is a path for `Bun.serve`, for example `/users/:id`.
 *
 * @category routing
 */
export type RouteTable = Record<string, RouteHandlers>;

/**
 * A route file and the requests that it handles.
 *
 * @category routing
 */
export type Route = {
    /** The path for `Bun.serve`, for example `/users/:id`. */
    readonly pattern: string;
    /** `undefined` selects the fallback. OPTIONS and HEAD delegated to GET bypass it. */
    readonly method: Method | undefined;
    /** The name of the `[...name]` parameter. `Bun.serve` does not supply its value. */
    readonly catchAll: string | undefined;
    readonly file: string;
};

/**
 * A pipeline that handles the requests of a route.
 *
 * @category routing
 */
export type RoutePipeline = {
    run(request: BunRequest): Response | Promise<Response>;
};

/**
 * A route with the pipeline from its file.
 *
 * @category routing
 */
export type LoadedRoute = Route & {
    readonly pipeline: RoutePipeline;
};

/**
 * Converts a path such as `users/[id]/@get` to a route.
 *
 * @category routing
 */
export function parseRoute({path, file}: PathEntry): Route {
    const {data, error} = RoutePathSchema.safeParse(path);
    assert(
        data,
        new AssertionException(
            `Invalid route file "${file}":\n${error?.issues.map(({message}) => message).join("\n")}`,
        ),
    );

    const pattern: string[] = [];
    let method: Method | undefined;
    let catchAll: string | undefined;

    for (const segment of data) {
        switch (segment.type) {
            case "static":
                pattern.push(segment.name);
                break;
            case "parameter":
                pattern.push(`:${segment.name}`);
                break;
            case "catchAll":
                pattern.push("*");
                catchAll = segment.name;
                break;
            case "method":
                method = segment.method;
                break;
            case "index":
                break;
            case "metadata":
                throw new AssertionException(`"${file}" contains metadata, not a route`);
        }
    }

    return {pattern: `/${pattern.join("/")}`, method, catchAll, file};
}

/**
 * Loads the module of each entry and checks that its default export is a route pipeline.
 * The function checks all file names before it loads the first module.
 *
 * @category routing
 */
export async function loadRoutes(entries: PathEntry[]): Promise<LoadedRoute[]> {
    const routes = entries.map(parseRoute);

    return Promise.all(routes.map(async (route) => ({...route, pipeline: await loadPipeline(route.file)})));
}

async function loadPipeline(file: string): Promise<RoutePipeline> {
    const module: unknown = await import(file);
    assert(
        object.is(module) && object.has(module, "default"),
        new AssertionException(`Route module "${file}" has no default export`),
    );

    assert(
        inout.isOriginOf(module.default),
        new AssertionException(`Default export of route module "${file}" was not created with WebUnit.pipe`),
    );

    return module.default;
}

/**
 * Creates the `routes` option of `Bun.serve`.
 * If two files handle the same requests, the function throws an error.
 *
 * @category routing
 */
export function createRoutes<TRoute extends Route>(
    routes: TRoute[],
    handle: (route: TRoute) => RouteHandler,
): RouteTable {
    const table: RouteTable = {};
    // Parameter names do not distinguish routes: `/users/:id` and `/users/:name` match the same requests.
    const groups = Map.groupBy(routes, ({pattern}) => pattern.replace(/:\w+/g, ":"));

    for (const group of groups.values()) {
        const [first] = group;
        const files = new Map<Method | undefined, TRoute>();

        for (const route of group) {
            assert(
                route.pattern === first?.pattern && route.catchAll === first.catchAll,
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

function createHandlers<TRoute extends Route>(
    pattern: string,
    files: Map<Method | undefined, TRoute>,
    handle: (route: TRoute) => RouteHandler,
): RouteHandlers {
    const handlers: RouteHandlers = {};
    const fallback = files.get(undefined);
    let other: RouteHandler | undefined;

    if (fallback) {
        other = handle(fallback);
    } else if (!pattern.endsWith("*")) {
        const allow = [...MethodSchema.values]
            .filter((name) => files.has(name) || (name === "HEAD" && files.has("GET")))
            .join(", ");
        other = () => new Response(null, {status: 405, headers: {allow}});
    }

    for (const name of MethodSchema.values) {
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
 * If the path contains an invalid escape sequence, the function throws a `ValidationException`.
 *
 * @category routing
 */
export function assignCatchAll(request: BunRequest, {pattern, catchAll}: Route): void {
    if (catchAll) {
        const position = pattern.split("/").length - 1;
        const segments = new URL(request.url).pathname.split("/").slice(position);

        Object.assign(request.params, {[catchAll]: segments.map(decode).join("/")});
    }
}

function decode(segment: string): string {
    try {
        return decodeURIComponent(segment);
    } catch (cause) {
        throw new ValidationException(`Invalid escape sequence in "${segment}"`, {cause});
    }
}
