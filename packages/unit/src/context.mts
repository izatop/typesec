import {dispose, resolve, runtime, service} from "@typesec/core";

import {ContextResolver} from "./ContextResolver.mjs";
import type {Application, Factory, SetupOptions} from "./interfaces.mjs";
import type {ProtoAbstract} from "./ProtoAbstract.mjs";
import {tracer} from "./tracer.mjs";

/**
 * Defines an application from a protocol, a context and metadata.
 * The function returns a factory that registers a handler for each entry point.
 * The service container supplies the shared context.
 * Each request uses a new protocol instance.
 * After validation, the factory releases the response and the protocol instance.
 *
 * @category protocol
 * @example export const app = context({name: "Test", proto: ServeProto, context: {version: 1}})
 */
export function context<TProto extends ProtoAbstract<TIn>, TIn, TRet, TContext>(
    args: SetupOptions<TContext, TProto, TIn, TRet>,
): Application<TContext, TProto, TIn, TRet> {
    const {proto, context = null, ...meta} = args;
    class ThisContextResolver extends ContextResolver<TContext> {}
    const factory: Factory<TContext, TProto, TIn, TRet> = ({handle, only, ...handleMeta}) => {
        return Object.assign(
            async function run(request: TIn) {
                runtime.only(only);

                const {context} = await resolve(ThisContextResolver);
                const instance = new proto(request);
                tracer.log("call( <%s>, <%o> )", handleMeta.name, request);

                const response = await handle.call(instance, {proto: instance, request, context});

                proto.validate(response);

                await dispose(response);
                await dispose(instance);

                return response;
            },
            {meta: handleMeta, proto},
        );
    };

    service(ThisContextResolver, () => ThisContextResolver.from(context), false);

    return Object.assign(factory, {meta, proto, context}) as Application<TContext, TProto, TIn, TRet>;
}
