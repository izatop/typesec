import {object} from "@typesec/the";
import {UnitEnvSchema} from "@typesec/unit";
import type {BunRequest} from "bun";
import z from "zod";

const Port = z.string().regex(/^\d{1,5}$/);
const SocketPath = z.string().regex(/^\/[^\0]+$/);

const TcpAddress = z
    .union([
        Port,
        z.templateLiteral([":", Port]),
        z.templateLiteral([z.hostname(), ":", Port]),
        z.templateLiteral(["[", z.ipv6(), "]:", Port]),
    ])
    .transform((address) => {
        const separator = address.lastIndexOf(":");
        const port = Number(address.slice(separator + 1));

        if (separator <= 0) return {port};

        const hostname = address.startsWith("[") ? address.slice(1, separator - 1) : address.slice(0, separator);

        return {hostname, port};
    })
    .refine(({port}) => port <= 65535, "LISTEN port must be between 0 and 65535");

/**
 * The address options for `Bun.serve`. An empty object leaves the address to Bun.
 *
 * @category unit
 * @see ListenSchema
 */
export type ListenOptions = {hostname?: string; port?: number} | {unix: string};

/**
 * Converts LISTEN into TCP or Unix socket options for Bun.serve.
 * An absent value leaves the address to Bun. Port zero requests a free port.
 *
 * @category unit
 */
export const ListenSchema = z
    .union(
        [
            TcpAddress,
            SocketPath.transform((unix) => ({unix})),
            z.templateLiteral(["unix:", SocketPath]).transform((address) => ({unix: address.slice(5)})),
        ],
        {error: "Invalid LISTEN. Expected a port, host:port, [IPv6]:port or unix:/path."},
    )
    .transform((options): ListenOptions => options)
    .default({});

/**
 * Checks the environment of a web unit and converts LISTEN into options for `Bun.serve`.
 * Extend this schema to declare the variables of a subclass of `WebUnit`, `SiteUnit` or `RPCUnit`.
 *
 * @category unit
 * @example const ApiEnvSchema = WebEnvSchema.extend({API_ORIGIN: z.url()})
 * @see ListenSchema
 */
export const WebEnvSchema = UnitEnvSchema.extend({LISTEN: ListenSchema});

/**
 * The environment that a web unit receives in `context.env`.
 *
 * @category unit
 * @see WebEnvSchema
 */
export type WebEnv = z.output<typeof WebEnvSchema>;

/**
 * Checks that a value is a `Request` that `Bun.serve` passed to a route.
 * Such a request has `cookies`. The schema rejects a request created with `new Request`.
 *
 * @category unit
 */
export const RequestSchema = z.instanceof(Request).refine((value): value is BunRequest => object.has(value, "cookies"));

/**
 * Checks that a value is a `Response`.
 *
 * @category unit
 */
export const ResponseSchema = z.instanceof(Response);

/**
 * Checks a map from the names of error classes to HTTP status codes from 400 to 599.
 *
 * @category routing
 */
export const ErrorStatusesSchema = z.record(z.string(), z.int().min(400).max(599));

/**
 * HTTP status codes from 400 to 599 by the name of the error class.
 *
 * @category routing
 * @example const statuses: ErrorStatuses = {PaymentRequiredException: 402}
 */
export type ErrorStatuses = z.infer<typeof ErrorStatusesSchema>;

/**
 * Checks that a value is an HTTP method that a route file can select.
 *
 * @category routing
 */
export const MethodSchema = z.literal(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);

/**
 * An HTTP method that a route file can select.
 *
 * @category routing
 */
export type Method = z.infer<typeof MethodSchema>;

const ParameterNameSchema = z.string().regex(/^\w+$/);

const MethodNameSchema = z.literal([...MethodSchema.values].map((method) => method.toLowerCase() as Lowercase<Method>));

const IndexSegment = z.literal("index").transform(() => ({type: "index" as const}));

const StaticSegment = z
    .string()
    .regex(/^[^@[\]:*/]+$/)
    .transform((name) => ({type: "static" as const, name}));

const ParameterSegment = z
    .templateLiteral(["[", ParameterNameSchema, "]"])
    .transform((segment) => ({type: "parameter" as const, name: segment.slice(1, -1)}));

const CatchAllSegment = z
    .templateLiteral(["[...", ParameterNameSchema, "]"])
    .transform((segment) => ({type: "catchAll" as const, name: segment.slice(4, -1)}));

const MethodSegment = z
    .templateLiteral(["@", MethodNameSchema])
    .transform((segment) => ({type: "method" as const, method: segment.slice(1).toUpperCase() as Method}));

const MetadataSegment = z.literal("@metadata").transform(() => ({type: "metadata" as const}));

/**
 * Converts one segment of the path of a route file to its typed form.
 * To check the order of segments, use `RoutePathSchema`.
 *
 * @category routing
 * @example
 * PathSegmentSchema.parse("index")     // {type: "index"}
 * PathSegmentSchema.parse("users")     // {type: "static", name: "users"}
 * PathSegmentSchema.parse("[id]")      // {type: "parameter", name: "id"}
 * PathSegmentSchema.parse("[...path]") // {type: "catchAll", name: "path"}
 * PathSegmentSchema.parse("@get")      // {type: "method", method: "GET"}
 * PathSegmentSchema.parse("@metadata") // {type: "metadata"}
 * @see RoutePathSchema
 */
export const PathSegmentSchema = z.union(
    [IndexSegment, StaticSegment, ParameterSegment, CatchAllSegment, MethodSegment, MetadataSegment],
    {
        error: ({input}) =>
            `"${input}" is not a name, [name], [...name], index, @metadata or a method: @${[...MethodNameSchema.values].join(", @")}`,
    },
);

/**
 * One segment of the path of a route file. The member `type` tells the segments apart.
 *
 * @category routing
 * @see PathSegmentSchema
 */
export type PathSegment = z.output<typeof PathSegmentSchema>;

/** Matches `@get/users` and `index/users`. */
const FILE_NAME_AS_DIRECTORY = /(^|\/)(@[^/]*|index)\//;

/** Matches `[...path]/edit`, but not `[...path]/@get` or `[...path]/index`. */
const SEGMENT_AFTER_CATCH_ALL = /\[\.{3}\w+\]\/(?!@|index$)/;

/**
 * Checks the order of segments in the path of a route file and converts the path to typed segments.
 *
 * @category routing
 * @example
 * RoutePathSchema.parse("[...path]/@options")
 * // [{type: "catchAll", name: "path"}, {type: "method", method: "OPTIONS"}]
 */
export const RoutePathSchema = z
    .string()
    .refine((path) => !FILE_NAME_AS_DIRECTORY.test(path), {
        error: ({input}) => `"${input}" uses a method, @metadata or index as a directory, but it must be a file`,
    })
    .refine((path) => !SEGMENT_AFTER_CATCH_ALL.test(path), {
        error: ({input}) => `"${input}" continues after [...name], where only a method, @metadata or index is allowed`,
    })
    .transform((path) => path.split("/"))
    .pipe(z.array(PathSegmentSchema));
