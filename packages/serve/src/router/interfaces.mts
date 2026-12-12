import type {Fn, Rec} from "@typesec/the";
import type {Application, Meta, ProtoAbstract} from "@typesec/unit";
import type {z, ZodType} from "zod";

import type {Router, ServeInput} from "../index.mjs";

/**
 * The HTTP methods a route may answer.
 *
 * @category http
 */
export type Method = "GET" | "POST" | "PATCH" | "DELETE" | "OPTIONS" | "HEAD" | "PUT";

/**
 * Turns an error raised inside a route into a response.
 *
 * @category http
 */
export type RestOnError = (reason: unknown) => Response;

/**
 * The application, route metadata and optional error handler for `route`.
 *
 * @category http
 */
export type RouteArgs<TContext, TProto extends ProtoAbstract<ServeInput> = ProtoAbstract<ServeInput>> = Meta & {
    app: Application<TContext, TProto, ServeInput, Response>;
    error?: RestOnError;
};

/**
 * The default response type for a route.
 * The router uses `toString` unless you specify a schema with `as`.
 *
 * @category http
 */
export type RestResponse = {toString(): string};

/**
 * The named transforms for a route.
 * Each transform converts the request to a value for the handler.
 *
 * @category http
 */
export type RestTransforms = Rec<string, Fn<[ServeInput], any>>;

/**
 * The application and optional error handler for `rest`.
 * Each route supplies its own metadata.
 *
 * @category http
 */
export type RestArgs<TContext, TProto extends ProtoAbstract<ServeInput> = ProtoAbstract<ServeInput>> = {
    app: Application<TContext, TProto, ServeInput, Response>;
    error?: RestOnError;
};

/**
 * A route builder that needs only the route metadata.
 *
 * @category http
 */
export type RestHandle<TContext> = (meta: Meta) => Router<TContext, {}, RestResponse>;

/**
 * A synchronous request transform validated by a schema.
 *
 * @category http
 */
export type UseTransform<S extends ZodType> = Fn<[ServeInput], z.output<S>>;
/**
 * An asynchronous request transform validated by a schema.
 *
 * @category http
 */
export type UseTransformAsync<S extends ZodType> = Fn<[ServeInput], Promise<z.output<S>>>;
