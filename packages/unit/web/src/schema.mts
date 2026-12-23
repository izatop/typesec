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

const IndexSegment = z.literal("index").transform(() => ({type: "index" as const, weight: 2}));

const StaticSegment = z
    .string()
    .regex(/^[^@[\]:*/]+$/)
    .transform((name) => ({type: "static" as const, weight: 0, name}));

const ParameterSegment = z
    .templateLiteral(["[", ParameterNameSchema, "]"])
    .transform((segment) => ({type: "parameter" as const, weight: 0, name: segment.slice(1, -1)}));

const CatchAllSegment = z
    .templateLiteral(["[...", ParameterNameSchema, "]"])
    .transform((segment) => ({type: "catchAll" as const, weight: 1, name: segment.slice(4, -1)}));

const MethodSegment = z
    .templateLiteral(["@", MethodNameSchema])
    .transform((segment) => ({type: "method" as const, weight: 2, method: segment.slice(1).toUpperCase() as Method}));

const MetadataSegment = z.literal("@metadata").transform(() => ({type: "metadata" as const, weight: 2}));

/**
 * Converts one segment of the path of a route file to its typed form.
 * `weight` sets the order of segments in a path: only segments with the weight 0 can repeat, and weights cannot decrease.
 *
 * @category routing
 * @example
 * PathSegmentSchema.parse("index")     // {type: "index", weight: 2}
 * PathSegmentSchema.parse("users")     // {type: "static", weight: 0, name: "users"}
 * PathSegmentSchema.parse("[id]")      // {type: "parameter", weight: 0, name: "id"}
 * PathSegmentSchema.parse("[...path]") // {type: "catchAll", weight: 1, name: "path"}
 * PathSegmentSchema.parse("@get")      // {type: "method", weight: 2, method: "GET"}
 * PathSegmentSchema.parse("@metadata") // {type: "metadata", weight: 2}
 * @see RoutePathSchema
 */
export const PathSegmentSchema = z.union(
    [IndexSegment, StaticSegment, ParameterSegment, CatchAllSegment, MethodSegment, MetadataSegment],
    `Expected a name, [name], [...name], @metadata or a method: @${[...MethodNameSchema.values].join(", @")}`,
);

/**
 * One segment of the path of a route file. The member `type` tells the segments apart.
 *
 * @category routing
 * @see PathSegmentSchema
 */
export type PathSegment = z.output<typeof PathSegmentSchema>;

/**
 * Converts the path of a route file to typed segments and checks their order.
 * The name `index` is only valid at the end of a path.
 *
 * @category routing
 * @example
 * RoutePathSchema.parse("[...path]/@options")
 * // [{type: "catchAll", weight: 1, name: "path"}, {type: "method", weight: 2, method: "OPTIONS"}]
 */
export const RoutePathSchema = z
    .string()
    .transform((path) => path.split("/"))
    .pipe(
        z.array(PathSegmentSchema).superRefine((segments, ctx) => {
            for (const [position, {weight}] of segments.entries()) {
                const previous = segments[position - 1];

                if (previous && previous.weight > 0 && previous.weight >= weight) {
                    ctx.addIssue({
                        code: "custom",
                        path: [position],
                        message: `This segment cannot follow ${previous.type}`,
                    });
                }
            }
        }),
    );
