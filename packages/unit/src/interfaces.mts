import type {EnvModeType} from "@typesec/core";
import type {Fn, Fnify, Promisify} from "@typesec/the";

import type {ProtoAbstract} from "./ProtoAbstract.mjs";

/**
 * The directory for route discovery and an optional callback that runs when the protocol is ready.
 *
 * @category protocol
 */
export type MainArgs = {
    path: string;
    ready?: Fn<[], Promisify<void | AsyncDisposable | Disposable>>;
};

/**
 * A protocol class that accepts a request, runs the application and checks the response.
 *
 * @category protocol
 */
export type Proto<T extends ProtoAbstract<TIn>, TIn, TRet> = {
    new (input: TIn): T;
    run(args: MainArgs): Promise<void>;
    validate(value: unknown): value is TRet;
};

/**
 * A context value, a promise or a function that returns either one.
 *
 * @category protocol
 */
export type ContextFactory<TContext> = Fnify<Promisify<TContext>>;

/**
 * The metadata for an application and its handlers.
 *
 * @category protocol
 */
export type Meta = {
    name: string;
    only?: EnvModeType;
    description?: string;
};

/**
 * A value with metadata attached.
 *
 * @category protocol
 */
export type WithMeta<T> = T & {meta: Meta};

/**
 * The protocol, context factory and metadata for an application.
 *
 * @category protocol
 */
export type SetupOptions<TContext, TProto extends ProtoAbstract<TIn>, TIn, TRet> = Meta & {
    proto: Proto<TProto, TIn, TRet>;
    context: ContextFactory<TContext>;
};

/**
 * The request, context and protocol instance for a handler.
 *
 * @category protocol
 */
export type HandleArgs<TContext, TProto extends ProtoAbstract<TIn>, TIn> = {
    request: TIn;
    context: TContext;
    proto: TProto;
};

/**
 * A request handler for one entrypoint.
 *
 * @category protocol
 */
export type Handle<TContext, TProto extends ProtoAbstract<TIn>, TIn, TRet> = (
    args: HandleArgs<TContext, TProto, TIn>,
) => Promisify<TRet>;

/**
 * The default export of a route module.
 * It contains the handler, metadata and protocol.
 *
 * @category protocol
 */
export type HandleEntry<TProto extends ProtoAbstract<TIn>, TIn, TRet> = WithMeta<Fn<[TIn], Promisify<TRet>>> & {
    proto: Proto<TProto, TIn, TRet>;
};

/**
 * The arguments that an application factory uses to create an entry point.
 *
 * @category protocol
 */
export type FactoryArgs<TContext, TProto extends ProtoAbstract<TIn>, TIn, TRet> = Meta & {
    handle: Handle<TContext, TProto, TIn, TRet>;
};

/**
 * Creates an entry point from a handler and metadata.
 *
 * @category protocol
 */
export type Factory<TContext, TProto extends ProtoAbstract<TIn>, TIn, TRet> = (
    args: FactoryArgs<TContext, TProto, TIn, TRet>,
) => HandleEntry<TProto, TIn, TRet>;

/**
 * The default export of an application module.
 * The factory includes the protocol and context.
 *
 * @category protocol
 */
export type Application<TContext, TProto extends ProtoAbstract<TIn>, TIn, TRet> = WithMeta<
    Factory<TContext, TProto, TIn, TRet> & {
        proto: Proto<TProto, TIn, TRet>;
        context: ContextFactory<TContext>;
    }
>;
