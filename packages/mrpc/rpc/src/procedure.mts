import {fn} from "@typesec/the/fn";
import type {Promisify} from "@typesec/the/type";
import type z from "zod";

import type {Contract} from "./class/Contract.mjs";
import type {ProcedureAbstract} from "./class/ProcedureAbstract.mjs";
import {ProcedureAsync} from "./class/ProcedureAsync.mjs";
import {ProcedureFactory} from "./class/ProcedureFactory.mjs";
import type {ProcedureSync} from "./class/ProcedureSync.mjs";
import type {ProcedureAsyncGenerator, ZodSubscription} from "./index.mjs";
import type {ProcedureHandler, Schema} from "./interfaces.mjs";

/**
 * A middleware function that creates the context of a handler from the context of the backend.
 *
 * @category rpc
 */
export type UseContextFn<TContext, TNextContext> = (context: TContext) => Promisify<TNextContext>;

/**
 * The call signatures that create procedures with one context type.
 * The output schema and the return type of the handler select the signature.
 *
 * @category rpc
 */
export type ContextualProcedure<TContext> = {
    <TIn extends Schema, TOut extends Schema>(contract: Contract<TIn, TOut>): ProcedureFactory<TContext, TIn, TOut>;
    <TIn extends Schema, TOut extends Schema>(
        contract: Contract<TIn, TOut>,
        handle: ProcedureHandler<TContext, TIn, Promise<z.output<TOut>>>,
    ): ProcedureAsync<TContext, TIn, TOut>;
    <TIn extends Schema, TOut extends Schema, TSub extends ZodSubscription<TOut>>(
        contract: Contract<TIn, TSub>,
        handle: ProcedureHandler<TContext, TIn, z.output<TSub>>,
    ): ProcedureAsyncGenerator<TContext, TIn, TOut, TSub>;
    <TIn extends Schema, TOut extends Schema>(
        contract: Contract<TIn, TOut>,
        handle: ProcedureHandler<TContext, TIn, z.output<TOut>>,
    ): ProcedureSync<TContext, TIn, TOut>;
};

function producer<TContext, TIn extends Schema, TOut extends Schema>(
    contract: Contract<TIn, TOut>,
): ProcedureFactory<TContext, TIn, TOut>;
function producer<TContext, TIn extends Schema, TOut extends Schema>(
    contract: Contract<TIn, TOut>,
    handle: ProcedureHandler<TContext, TIn, Promise<z.output<TOut>>>,
): ProcedureAsync<TContext, TIn, TOut>;
function producer<TContext, TIn extends Schema, TOut extends Schema, TSub extends ZodSubscription<TOut>>(
    contract: Contract<TIn, TSub>,
    handle: ProcedureHandler<TContext, TIn, z.output<TSub>>,
): ProcedureAsyncGenerator<TContext, TIn, TOut, TSub>;
function producer<TContext, TIn extends Schema, TOut extends Schema>(
    contract: Contract<TIn, TOut>,
    handle: ProcedureHandler<TContext, TIn, z.output<TOut>>,
): ProcedureSync<TContext, TIn, TOut>;
function producer(
    contract: Contract<any, any>,
    handle?: ProcedureHandler<any, any, any>,
): ProcedureAbstract<any, any, any, any, any> | ProcedureFactory<any, any, any> {
    if (fn.is(handle, "function")) {
        const factory = new ProcedureFactory(contract);

        return factory.create(handle);
    }

    return new ProcedureFactory(contract);
}

/**
 * The type of `procedure.use`, which sets the context type or the middleware of new procedures.
 *
 * @category rpc
 */
export type Use<TContext> = {
    <TNextContext>(): ProcedureProducer<TNextContext>;
    <TNextContext>(fn: UseContextFn<TContext, TNextContext>): ProcedureProducer<TNextContext>;
};

/**
 * The members of a procedure builder that change the context.
 *
 * @category rpc
 */
export type ProcedureProducerParams<TContext> = {
    /**
     * @deprecated Use `use` instead.
     */
    contextual: <TContext>() => ProcedureProducer<TContext>;
    use: Use<TContext>;
};

/**
 * A function that creates procedures with one context type, with the method `use`.
 *
 * @category rpc
 */
export type ProcedureProducer<TContext> = ContextualProcedure<TContext> & ProcedureProducerParams<TContext>;

type FactoryBuilder = (contract: Contract<any, any>) => ProcedureFactory<any, any, any>;

/** Creates the method `use` for a producer. Its middleware runs after the middleware of `build`. */
function createUse(build: FactoryBuilder): Use<any> {
    return (fn?: UseContextFn<any, any>) => createProducer(fn ? (contract) => build(contract).use(fn) : build);
}

function createProducer(build: FactoryBuilder): ProcedureProducer<any> {
    const use = createUse(build);

    const create = (contract: Contract<any, any>, handle?: ProcedureHandler<any, any, any>) => {
        const factory = build(contract);

        return handle ? factory.create(handle) : factory;
    };

    return Object.assign(create, {contextual: use, use}) as ProcedureProducer<any>;
}

const use: Use<unknown> = createUse((contract) => new ProcedureFactory(contract));
const params: ProcedureProducerParams<unknown> = {contextual: use, use};
const procedure = Object.assign(producer, params);

/**
 * Creates a procedure from a contract and a handler.
 * The handler returns a value or a promise. Middleware makes ordinary calls asynchronous.
 * For a contract with a subscription, the handler is an async generator.
 * If you omit the handler, the function returns a `ProcedureFactory`.
 *
 * To set the context type, call `procedure.use<TContext>()`. To create the context in middleware, call
 * `procedure.use(middleware)`. Each step receives the previous result. A type-only call preserves
 * earlier steps. A failure skips the remaining steps and the handler.
 * For subscriptions, middleware starts when the consumer first reads the stream.
 *
 * @category rpc
 * @example
 * procedure(StringCountContract, ({input}) => input.length);
 * procedure.use<Math>()(RoundContract, async ({context, input}) => context.round(input));
 * @see ProcedureFactory
 */
export {procedure};
