import {type Override, override} from "@typesec/the";
import type {Application, Handle, HandleEntry, Meta, ProtoAbstract} from "@typesec/unit";
import {z} from "zod";

import {type ServeInput, type ServeProto} from "../index.mjs";
import type {RestOnError, RestTransforms, RouteArgs} from "./interfaces.mjs";
import {RestProto} from "./RestProto.mjs";

/**
 * Defines a route and tracks its types.
 * Use `use` to add request transforms for `proto.parse`.
 * Use `as` to specify the response type.
 * To register the handler, call the method for the HTTP operation.
 *
 * @category http
 */
export class Router<TContext, TTransforms extends RestTransforms = {}, TRet = Response> {
    readonly #meta: Meta;
    readonly #app: Application<TContext, ProtoAbstract<ServeInput>, ServeInput, Response>;
    readonly #map: TTransforms;
    readonly #as?: z.ZodType;
    readonly #error?: RestOnError;

    constructor({app, error, ...meta}: RouteArgs<TContext>, map: TTransforms, as?: z.ZodType) {
        this.#app = app;
        this.#error = error;
        this.#meta = meta;
        this.#map = map;
        this.#as = as;
    }

    /**
     * The metadata for this route.
     *
     * @category http
     */
    public get meta(): Meta {
        return this.#meta;
    }

    /**
     * The current set of request transforms for this route.
     *
     * @category http
     */
    public get map(): Partial<TTransforms> {
        return this.#map;
    }

    /**
     * Adds named request transforms.
     * The handler can select a transform with `proto.parse`.
     *
     * @category http
     */
    public use<S extends RestTransforms>(rest: S): Router<TContext, Override<TTransforms, S>, TRet> {
        return new Router<TContext, Override<TTransforms, S>, TRet>(
            {app: this.#app, error: this.#error, ...this.#meta},
            override(this.#map, rest),
            this.#as,
        );
    }

    /**
     * Sets the schema that validates and converts the handler result.
     *
     * @category http
     */
    public as<S extends z.ZodType>(as: S): Router<TContext, TTransforms, z.input<S>> {
        return new Router<TContext, TTransforms, z.input<S>>(
            {app: this.#app, error: this.#error, ...this.#meta},
            this.#map,
            as,
        );
    }

    /**
     * Registers the handler for GET.
     *
     * @category http
     */
    public get<TProto extends RestProto<TTransforms>>(
        handle: Handle<TContext, TProto, ServeInput, TRet>,
    ): HandleEntry<ServeProto, ServeInput, Response> {
        return this.#app({
            ...this.#meta,
            handle: this.#wrap(async ({context, request}) => {
                const proto = new RestProto<TTransforms>(request, this.#map) as TProto;

                const response = await handle({
                    context,
                    request,
                    proto,
                });

                return this.#as ? z.parse(this.#as, response) : (new Response(`${response}`) as any);
            }),
        });
    }

    /**
     * Registers the handler for POST.
     *
     * @category http
     */
    public post<TProto extends RestProto<TTransforms>>(
        handle: Handle<TContext, TProto, ServeInput, TRet>,
    ): HandleEntry<ServeProto, ServeInput, Response> {
        return this.#app({
            ...this.#meta,
            handle: this.#wrap(async ({context, request}) => {
                const proto = new RestProto<TTransforms>(request, this.#map) as TProto;

                const response = await handle({
                    context,
                    request,
                    proto,
                });

                return this.#as ? z.parse(this.#as, response) : (new Response(`${response}`) as any);
            }),
        });
    }

    /**
     * Registers the handler for PUT.
     *
     * @category http
     */
    public put<TProto extends RestProto<TTransforms>>(
        handle: Handle<TContext, TProto, ServeInput, TRet>,
    ): HandleEntry<ServeProto, ServeInput, Response> {
        return this.post(handle);
    }

    /**
     * Registers the handler for PATCH.
     *
     * @category http
     */
    public patch<TProto extends RestProto<TTransforms>>(
        handle: Handle<TContext, TProto, ServeInput, TRet>,
    ): HandleEntry<ServeProto, ServeInput, Response> {
        return this.post(handle);
    }

    /**
     * Registers the handler for DELETE.
     *
     * @category http
     */
    public delete<TProto extends RestProto<TTransforms>>(
        handle: Handle<TContext, TProto, ServeInput, TRet>,
    ): HandleEntry<ServeProto, ServeInput, Response> {
        return this.post(handle);
    }

    #wrap(
        handle: Handle<TContext, ProtoAbstract<ServeInput>, ServeInput, Response>,
    ): Handle<TContext, ProtoAbstract<ServeInput>, ServeInput, Response> {
        return async (...args) => {
            try {
                return await handle(...args);
            } catch (reason) {
                if (this.#error) {
                    return this.#error(reason);
                }

                throw reason;
            }
        };
    }
}
