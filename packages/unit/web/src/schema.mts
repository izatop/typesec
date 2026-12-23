import {object} from "@typesec/the";
import type {BunRequest} from "bun";
import z from "zod";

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
 * @example {PaymentRequiredException: 402}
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
